import { TestBed } from "@angular/core/testing";
import { describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { AgentOverlapMap, type OverlapConflict, type OverlapPerson } from "./agent-overlap-map";

const people: OverlapPerson[] = [
  { id: "priya", name: "Priya Nair", note: "Pricing page" },
  { id: "lena", name: "Lena Vogel", note: "Billing emails" },
  { id: "jonas", name: "Jonas Weber", note: "Onboarding flow" },
];

const conflicts: OverlapConflict[] = [
  {
    id: "c1",
    label: "Contradicts",
    title: "Priya raises the Pro limit to 50 seats while Lena keeps 25",
    severity: "high",
    sides: [
      { personId: "priya", agentName: "Claude Code", harness: "claude-code" },
      { personId: "lena", agentName: "Codex", harness: "codex" },
    ],
  },
  {
    id: "c2",
    label: "Touches",
    title: "Both edit the plan picker",
    severity: "low",
    sides: [
      { personId: "jonas", agentName: "Gemini" },
      { personId: "lena", agentName: "Codex", harness: "codex" },
    ],
  },
];

function draw(
  extra: {
    people?: OverlapPerson[];
    conflicts?: OverlapConflict[];
    selectedConflictId?: string | null;
    selectedPersonId?: string | null;
    highlightedConflictId?: string | null;
  } = {},
) {
  TestBed.configureTestingModule({ imports: [AgentOverlapMap] });
  const fixture = TestBed.createComponent(AgentOverlapMap);
  fixture.componentRef.setInput("people", extra.people ?? people);
  fixture.componentRef.setInput("conflicts", extra.conflicts ?? conflicts);
  fixture.componentRef.setInput("harnesses", { "claude-code": { name: "Claude Code" } });
  if ("selectedConflictId" in extra) {
    fixture.componentRef.setInput("selectedConflictId", extra.selectedConflictId);
  }
  if ("selectedPersonId" in extra) {
    fixture.componentRef.setInput("selectedPersonId", extra.selectedPersonId);
  }
  if ("highlightedConflictId" in extra) {
    fixture.componentRef.setInput("highlightedConflictId", extra.highlightedConflictId);
  }
  fixture.detectChanges();
  return fixture;
}

function buttonByLabel(root: HTMLElement, label: string): HTMLButtonElement {
  const button = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (entry) => entry.getAttribute("aria-label") === label,
  );
  if (!button) throw new Error(`missing button: ${label}`);
  return button;
}

describe("AgentOverlapMap", () => {
  it("names every agent with its overlap count", () => {
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    expect(buttonByLabel(root, "Priya Nair’s Claude Code, 1 overlap")).toBeTruthy();
    expect(buttonByLabel(root, "Lena Vogel’s Codex, 2 overlaps")).toBeTruthy();
    expect(root.querySelector(".ui-aomc__count")?.textContent?.trim()).toBe("2");
  });

  it("labels every conflict with its badge and its sentence", () => {
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    expect(
      buttonByLabel(
        root,
        "Contradicts – Priya raises the Pro limit to 50 seats while Lena keeps 25",
      ),
    ).toBeTruthy();
    const legend = root.querySelector('[aria-label="Severity"]');
    expect(legend?.textContent).toContain("Needs a decision");
    expect(legend?.textContent).toContain("Minor");
  });

  it("opens a conflict card with the severity in words", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const onSelectConflict = vi.fn();
    fixture.componentInstance.onSelectConflict.subscribe(onSelectConflict);
    const badge = [...root.querySelectorAll<HTMLButtonElement>("button")].find((entry) =>
      entry.getAttribute("aria-label")?.startsWith("Contradicts –"),
    );
    if (!badge) throw new Error("missing conflict badge");
    await user.click(badge);
    fixture.detectChanges();
    expect(onSelectConflict).toHaveBeenCalledWith("c1");
    const card = root.querySelector('[role="dialog"][aria-label="Contradicts details"]');
    expect(card?.textContent).toContain("Needs a decision");
    expect(card?.textContent).toContain("Priya Nair");
  });

  it("lists the people nobody overlaps with as in sync", () => {
    const fixture = draw({ conflicts: [conflicts[0]!] });
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".ui-aomc__sync")?.textContent?.replace(/\s+/g, " ").trim()).toBe(
      "Jonas Weber is in sync",
    );
  });

  it("opens an agent card and closes it again on Escape", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const onSelectPerson = vi.fn();
    fixture.componentInstance.onSelectPerson.subscribe(onSelectPerson);
    const agent = buttonByLabel(root, "Lena Vogel’s Codex, 2 overlaps");
    await user.click(agent);
    fixture.detectChanges();
    expect(onSelectPerson).toHaveBeenCalledWith("lena");
    const card = root.querySelector('[role="dialog"][aria-label="Lena Vogel’s Codex"]');
    expect(card?.textContent).toContain("Billing emails");
    expect(card?.textContent).toContain("Touches");
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(agent);
  });

  it("keeps one card open at a time", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const badge = [...root.querySelectorAll<HTMLButtonElement>("button")].find((entry) =>
      entry.getAttribute("aria-label")?.startsWith("Contradicts –"),
    );
    if (!badge) throw new Error("missing conflict badge");
    await user.click(badge);
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"][aria-label="Contradicts details"]')).toBeTruthy();
    await user.click(buttonByLabel(root, "Priya Nair’s Claude Code, 1 overlap"));
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"][aria-label="Contradicts details"]')).toBeNull();
    expect(
      root.querySelector('[role="dialog"][aria-label="Priya Nair’s Claude Code"]'),
    ).toBeTruthy();
  });

  it("says so when nobody overlaps", () => {
    const fixture = draw({ conflicts: [] });
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".ui-aomc__empty")?.textContent).toBe(
      "No overlaps right now – everyone’s agents are in sync",
    );
  });

  it("follows the selected prop when the caller owns the state", async () => {
    const user = userEvent.setup();
    const fixture = draw({ selectedConflictId: "c1" });
    const root = fixture.nativeElement as HTMLElement;
    const onSelectConflict = vi.fn();
    fixture.componentInstance.onSelectConflict.subscribe(onSelectConflict);
    expect(root.querySelector('[role="dialog"][aria-label="Contradicts details"]')).toBeTruthy();
    const badge = [...root.querySelectorAll<HTMLButtonElement>("button")].find((entry) =>
      entry.getAttribute("aria-label")?.startsWith("Contradicts –"),
    );
    if (!badge) throw new Error("missing conflict badge");
    await user.click(badge);
    fixture.detectChanges();
    expect(onSelectConflict).toHaveBeenCalledWith(null);
    expect(root.querySelector('[role="dialog"][aria-label="Contradicts details"]')).toBeTruthy();
  });
});
