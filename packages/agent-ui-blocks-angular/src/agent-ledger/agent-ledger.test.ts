import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentLedger, type RecordEntry } from "./agent-ledger";

const NOW = Date.UTC(2026, 4, 12, 12);

const ENTRIES: RecordEntry[] = [
  {
    id: "email",
    action: "Sent email",
    target: "3,812 customers",
    system: "HubSpot",
    at: NOW - 10_000,
    detail: "New price and the code LAUNCH20",
    dependsOn: ["price"],
    reversible: false,
  },
  {
    id: "price",
    action: "Changed price",
    target: "Pro plan",
    system: "Stripe",
    at: NOW - 120_000,
    change: ["$29 / month", "$34 / month"],
  },
  {
    id: "deals",
    action: "Updated 212 deals",
    target: "Renewals in Q4",
    system: "HubSpot",
    at: NOW - 60_000,
    change: ["$29 per seat", "$34 per seat"],
    dependsOn: ["price"],
  },
];

function mount(overrides: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(AgentLedger);
  fixture.componentRef.setInput("entries", ENTRIES);
  fixture.componentRef.setInput("now", NOW);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentLedger>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function rowOf(fixture: ComponentFixture<AgentLedger>, text: string): HTMLElement {
  const rows = [...root(fixture).querySelectorAll<HTMLElement>("li")];
  const row = rows.find((item) => item.textContent?.includes(text));
  if (!row) throw new Error(`no row for ${text}`);
  return row;
}

function buttonWith(
  fixture: ComponentFixture<AgentLedger>,
  name: string,
): HTMLButtonElement | null {
  return root(fixture).querySelector(`button[aria-label="${name}"]`);
}

async function clickButton(fixture: ComponentFixture<AgentLedger>, name: string): Promise<void> {
  const user = userEvent.setup();
  const button = buttonWith(fixture, name);
  if (!button) throw new Error(`no button named ${name}`);
  await user.click(button);
  fixture.detectChanges();
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentLedger", () => {
  it("lists changes newest first, labelled by the title", () => {
    const fixture = mount({ agent: "Launch agent" });

    const items = [...root(fixture).querySelectorAll("li")];
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Sent email");
    expect(items[1]).toHaveTextContent("Updated 212 deals");
    expect(items[2]).toHaveTextContent("Changed price");
    expect(root(fixture).textContent).toContain("Launch agent");
    expect(root(fixture).textContent).toContain("$29 / month");
    expect(root(fixture).textContent).toContain("10s ago");

    const list = root(fixture).querySelector("ol")!;
    const title = root(fixture).querySelector(".ui-ldgc__title") as HTMLElement;
    expect(list).toHaveAttribute("aria-labelledby", title.id);
  });

  it("undoes a change together with what builds on it", async () => {
    const onUndo = vi.fn();
    const fixture = mount({ onUndo });
    fixture.componentInstance.onUndo.subscribe(onUndo);

    await clickButton(fixture, "Undo: Changed price Pro plan – and 2 that build on it");

    expect(onUndo).toHaveBeenCalledWith(["price", "deals"]);
    expect(rowOf(fixture, "Changed price")).toHaveAttribute("data-undone");
    expect(rowOf(fixture, "Updated 212 deals")).toHaveAttribute("data-undone");
    expect(buttonWith(fixture, "Redo: Changed price Pro plan")).not.toBeNull();
    expect(buttonWith(fixture, "Redo: Updated 212 deals Renewals in Q4")).not.toBeNull();
    expect(root(fixture).querySelector(".ui-ldgc__sum-undone")).toHaveTextContent("2 undone");
  });

  it("shows the time slot as the action slot on hover", async () => {
    const user = userEvent.setup();
    const fixture = mount();

    const row = rowOf(fixture, "Changed price");
    expect(row.querySelector(".ui-ldgc__time")).toHaveAttribute("data-hide");
    const undo = buttonWith(fixture, "Undo: Changed price Pro plan – and 2 that build on it")!;
    await user.hover(undo);
    fixture.detectChanges();
    expect(row).toHaveAttribute("data-preview");
  });

  it("flags what builds on a pointed change and what cannot be taken back", () => {
    const fixture = mount({ focusEntry: "price" });

    const also = root(fixture).querySelector(".ui-ldgc__flag[data-kind='also']");
    expect(also).toHaveTextContent("Also undone");
    expect(rowOf(fixture, "Updated 212 deals")).toHaveAttribute("data-chain", "also");

    const retained = root(fixture).querySelector(".ui-ldgc__flag[data-kind='kept']");
    expect(retained).toHaveTextContent("Can't undo");
    expect(rowOf(fixture, "Sent email")).toHaveAttribute("data-chain", "kept");
  });

  it("never offers undo on an irreversible change", () => {
    const fixture = mount();

    expect(buttonWith(fixture, "Undo: Sent email 3,812 customers")).toBeNull();
    expect(root(fixture).textContent).not.toContain("Can't undo");
  });

  it("reads a single detail line when there is no before and after", () => {
    const fixture = mount();

    const detail = root(fixture).querySelector(".ui-ldgc__detail");
    expect(detail).toHaveTextContent("New price and the code LAUNCH20");
    expect(rowOf(fixture, "Changed price").querySelector(".ui-ldgc__arrow")).toHaveAttribute(
      "aria-label",
      "to",
    );
  });

  it("keeps a controlled undone list", async () => {
    const onRedo = vi.fn();
    const fixture = mount({ reverted: ["deals"], onRedo });
    fixture.componentInstance.onRedo.subscribe(onRedo);

    expect(root(fixture).querySelector(".ui-ldgc__sum-undone")).toHaveTextContent("1 undone");
    await clickButton(fixture, "Redo: Updated 212 deals Renewals in Q4");
    expect(root(fixture).querySelector(".ui-ldgc__sum-undone")).toHaveTextContent("1 undone");
    expect(rowOf(fixture, "Updated 212 deals")).toHaveAttribute("data-undone");
  });

  it("focuses through Undo buttons and lights the chain, Enter undoes", async () => {
    const onUndo = vi.fn();
    const fixture = mount({ onUndo });
    fixture.componentInstance.onUndo.subscribe(onUndo);
    const user = userEvent.setup();

    await user.tab();
    expect(buttonWith(fixture, "Undo: Updated 212 deals Renewals in Q4")).toHaveFocus();

    await user.tab();
    expect(
      buttonWith(fixture, "Undo: Changed price Pro plan – and 2 that build on it"),
    ).toHaveFocus();
    fixture.detectChanges();
    expect(rowOf(fixture, "Changed price")).toHaveAttribute("data-preview");
    expect(root(fixture).textContent).toContain("Also undone");

    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(onUndo).toHaveBeenCalledWith(["price", "deals"]);
  });

  it("undoes with Space and redoes the same ids", async () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const fixture = mount({ onUndo, onRedo });
    fixture.componentInstance.onUndo.subscribe(onUndo);
    fixture.componentInstance.onRedo.subscribe(onRedo);
    const user = userEvent.setup();

    await user.tab();
    await user.keyboard(" ");
    fixture.detectChanges();
    expect(onUndo).toHaveBeenCalledWith(["deals"]);

    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(onRedo).toHaveBeenCalledWith(["deals"]);
  });

  it("strikes a row and staggers it by display order once undone", async () => {
    const fixture = mount();

    await clickButton(fixture, "Undo: Changed price Pro plan – and 2 that build on it");

    const row = rowOf(fixture, "Changed price");
    expect(row.getAttribute("style")).toContain("--o");
    expect(row).toHaveAttribute("data-undone");
  });
});
