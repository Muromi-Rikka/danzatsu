import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AgentFindings, type Finding, type FindingAgent } from "./agent-findings";

const NOW = Date.UTC(2026, 4, 12, 12);

const AGENTS: FindingAgent[] = [
  { id: "sec", name: "Security agent", step: "Reading auth.ts", done: 3, total: 8 },
  { id: "tests", name: "Test agent", step: "Running suite", done: 8, total: 8 },
];

const FINDINGS: Finding[] = [
  {
    id: "f1",
    agentId: "sec",
    title: "Token refresh has no lock",
    severity: "critical",
    location: "src/lib/auth.ts",
    at: NOW - 120_000,
  },
  {
    id: "f2",
    agentId: "tests",
    title: "Retry test flakes on slow CI",
    severity: "warning",
    location: "tests/auth.test.ts",
    at: NOW - 60_000,
  },
  {
    id: "f3",
    agentId: "sec",
    title: "Add a test for expiring sessions",
    severity: "note",
    at: NOW - 10_000,
  },
];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AgentFindings> {
  const fixture = TestBed.createComponent(AgentFindings);
  fixture.componentRef.setInput("agents", AGENTS);
  fixture.componentRef.setInput("findings", FINDINGS);
  fixture.componentRef.setInput("now", NOW);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentFindings>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function buttonNamed(fixture: ComponentFixture<AgentFindings>, name: string | RegExp) {
  const buttons = [...root(fixture).querySelectorAll<HTMLButtonElement>("button")];
  return buttons.find((button) => {
    const label = button.getAttribute("aria-label") ?? "";
    const text = button.textContent ?? "";
    return typeof name === "string"
      ? label.includes(name) || text.includes(name)
      : name.test(label) || name.test(text);
  });
}

function findings(fixture: ComponentFixture<AgentFindings>): HTMLButtonElement[] {
  return [...root(fixture).querySelectorAll<HTMLButtonElement>(".ui-afc__finding")];
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentFindings", () => {
  it("lists agents with their progress and status", () => {
    const fixture = mount();

    expect(root(fixture).querySelector('[role="group"]')).toHaveAttribute(
      "aria-labelledby",
      root(fixture).querySelector(".ui-afc__title")!.id,
    );
    expect(root(fixture).querySelector(".ui-afc__progress")?.textContent.trim()).toBe(
      "11 of 16 checks",
    );
    expect(root(fixture).textContent).toContain("3/8");
    expect(root(fixture).textContent).toContain("Reading auth.ts");

    const running = buttonNamed(fixture, /Reading auth\.ts/)!;
    expect(running).toHaveAttribute("data-status", "running");
    expect(buttonNamed(fixture, /All checks done/)!).toHaveAttribute("data-status", "done");
  });

  it("counts criticals and warnings in the bar and per agent", () => {
    const fixture = mount();

    expect(root(fixture).querySelector('[aria-label="1 critical, 1 warning"]')).not.toBeNull();
    expect(root(fixture).querySelector('[aria-label="1 critical, 0 warnings"]')).not.toBeNull();
    const zero = buttonNamed(fixture, /All checks done/)!.querySelector("[data-zero]");
    expect(zero).not.toBeNull();
  });

  it("keeps the spark and severity marks on the React scale", () => {
    const fixture = mount();

    const spark = root(fixture).querySelector(".ui-afc__spark svg")!;
    expect(spark).toHaveAttribute("width", "14");
    expect(spark).toHaveAttribute("height", "14");
    expect(spark).toHaveAttribute("viewBox", "0 0 14 14");

    const marks = [...root(fixture).querySelectorAll(".ui-afc__mark")];
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) {
      expect(mark).toHaveAttribute("width", "10");
      expect(mark).toHaveAttribute("height", "10");
      expect(mark).toHaveAttribute("viewBox", "0 0 10 10");
    }
  });

  it("shows the newest findings first with a severity word for screen readers", () => {
    const fixture = mount();

    const items = findings(fixture);
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveAccessibleName(/^Note: ?Add a test for expiring sessions/);
    expect(items[1]).toHaveAccessibleName(/^Warning: ?Retry test flakes/);
    expect(items[2]).toHaveAccessibleName(/^Critical: ?Token refresh has no lock/);
    expect(items[2]).toHaveAccessibleName(/2m/);
  });

  it("filters to one agent, dims the rest and clears from the chip", async () => {
    const user = userEvent.setup();
    const fixture = mount();

    const toggle = buttonNamed(fixture, /Reading auth\.ts/)!;
    await user.click(toggle);
    fixture.detectChanges();

    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(toggle.className).toContain("ui-afc__agent");
    expect(buttonNamed(fixture, /All checks done/)!).toHaveAttribute("data-dim", "");
    expect(root(fixture).textContent).not.toContain("Retry test flakes on slow CI");
    expect(root(fixture).textContent).toContain("Token refresh has no lock");

    await user.click(
      root(fixture).querySelector('[aria-label="Show all agents (now only Security agent)"]')!,
    );
    fixture.detectChanges();
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(root(fixture).textContent).toContain("Retry test flakes on slow CI");
    expect(root(fixture).querySelector('[aria-label*="now only Security agent"]')).toBeNull();
  });

  it("toggles an agent with Enter and with Space, and opens a finding with Enter", async () => {
    const onOpen = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onOpen.subscribe(onOpen);
    const user = userEvent.setup();

    await user.tab();
    const first = buttonNamed(fixture, /Reading auth\.ts/)!;
    expect(first).toHaveFocus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(first).toHaveAttribute("aria-pressed", "true");
    await user.keyboard(" ");
    fixture.detectChanges();
    expect(first).toHaveAttribute("aria-pressed", "false");

    const finding = findings(fixture)[2]!;
    finding.focus();
    await user.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "f1" }));

    await user.keyboard(" ");
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("opens a finding by click", async () => {
    const onOpen = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onOpen.subscribe(onOpen);
    const user = userEvent.setup();

    await user.click(findings(fixture)[2]!);
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: "f1" }));
  });

  it("keeps one visible row plus the next one on its way out", () => {
    const fixture = mount({ findings: FINDINGS.slice(0, 2), rows: 1 });

    expect(findings(fixture)).toHaveLength(2);
    expect(root(fixture).querySelectorAll(".ui-afc__finding")).toHaveLength(2);
    const feed = root(fixture).querySelector<HTMLElement>(".ui-afc__feed")!;
    expect(feed.style.getPropertyValue("--ui-afc-shown")).toBe("1");
    expect(root(fixture).querySelector(".ui-afc__slot[data-out]")).not.toBeNull();

    fixture.componentRef.setInput("findings", FINDINGS);
    fixture.detectChanges();
    expect(findings(fixture)).toHaveLength(2);
    expect(root(fixture).querySelectorAll(".ui-afc__finding")).toHaveLength(2);
    expect(root(fixture).querySelector(".ui-afc__slot[data-out]")).not.toBeNull();
  });

  it("stacks slots by their row and pins the measured column widths", () => {
    const fixture = mount();

    const slots = root(fixture).querySelectorAll<HTMLElement>(".ui-afc__slot");
    expect(slots[1]?.style.transform).toBe("translateY(40px)");
    const container = root(fixture).querySelector<HTMLElement>(".ui-afc")!;
    expect(container.style.getPropertyValue("--ui-afc-rows")).toBe("4");
    expect(container.style.getPropertyValue("--ui-afc-count-w")).toBe("3ch");
    expect(container.style.getPropertyValue("--ui-afc-found-w")).toBe("calc(38px + 2ch)");
  });

  it("says when nothing was found, and when a filter has nothing", async () => {
    const user = userEvent.setup();
    const fixture = mount({ findings: [] });

    expect(root(fixture).textContent).toContain("Nothing found yet");
    expect(root(fixture).querySelector(".ui-afc__empty")).not.toBeNull();
    expect(root(fixture).querySelectorAll('[aria-label="0 critical, 0 warnings"]')).toHaveLength(3);

    fixture.componentRef.setInput("findings", FINDINGS.slice(1, 2));
    fixture.detectChanges();
    await user.click(buttonNamed(fixture, /Reading auth\.ts/)!);
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-afc__none")).toBeNull();
    expect(root(fixture).textContent).toContain("Nothing found yet");
  });
});
