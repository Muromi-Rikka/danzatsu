import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CostWaterfall, type CostMode, type CostStep } from "./cost-waterfall";

const steps: CostStep[] = [
  {
    id: "plan",
    name: "Plan the report",
    kind: "llm",
    status: "done",
    model: "Opus 5.5",
    tokensIn: 4_120,
    tokensOut: 960,
    cost: 0.044,
    duration: 3_000,
    input: "Write a report on LLM API prices",
    output: "1. Research 2. Write 3. Review",
  },
  {
    id: "research",
    name: "Researcher",
    kind: "agent",
    status: "running",
    model: "Gemini 3.8 Flash",
    duration: 8_500,
    children: [
      {
        id: "s1",
        name: "web_search",
        kind: "tool",
        status: "done",
        cost: 0.01,
        tokensIn: 120,
        tokensOut: 40,
        duration: 1_300,
        input: '{ "query": "LLM API pricing 2026" }',
        output: "10 results",
      },
      {
        id: "s2",
        name: "read_page",
        kind: "tool",
        status: "failed",
        cost: 0.002,
        duration: 900,
        error: "404 — page moved",
      },
    ],
  },
  {
    id: "credit",
    name: "Cache credit",
    kind: "tool",
    status: "done",
    cost: -0.006,
    duration: 200,
  },
];

const root = (fixture: ComponentFixture<CostWaterfall>): HTMLElement =>
  fixture.nativeElement as HTMLElement;

function row(fixture: ComponentFixture<CostWaterfall>, name: string): HTMLElement {
  const found = [...root(fixture).querySelectorAll<HTMLElement>("[role='treeitem']")].find((item) =>
    (item.getAttribute("aria-label") ?? "").startsWith(`${name},`),
  );
  if (!found) throw new Error(`no row ${name}`);
  return found;
}

async function flush(fixture: ComponentFixture<unknown>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
  fixture.detectChanges();
}

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<CostWaterfall> {
  const fixture = TestBed.createComponent(CostWaterfall);
  fixture.componentRef.setInput("steps", steps);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("CostWaterfall", () => {
  it("renders the tree, adds sub-agents up and marks the most expensive step", () => {
    const fixture = mount({ task: "Report on LLM API prices" });
    const container = root(fixture);

    expect(container.querySelector(".ui-cwfc")?.getAttribute("data-mode")).toBe("cost");
    expect(container.querySelector("[role='tree']")?.getAttribute("aria-label")).toBe("Run cost");
    expect(row(fixture, "Plan the report").getAttribute("aria-level")).toBe("1");
    expect(row(fixture, "Researcher").getAttribute("aria-expanded")).toBe("true");
    expect(row(fixture, "web_search").getAttribute("aria-level")).toBe("2");
    expect(row(fixture, "web_search").hasAttribute("aria-expanded")).toBe(false);
    expect(row(fixture, "web_search").getAttribute("aria-hidden")).toBeNull();

    expect(row(fixture, "Plan the report").getAttribute("aria-label")).toBe(
      "Plan the report, LLM call, Done, $0.04, 5.1k tokens, 3.0s, most expensive",
    );
    expect(row(fixture, "Researcher").getAttribute("aria-label")).toBe(
      "Researcher, Sub-agent, Running, $0.01, 160 tokens, 8.5s",
    );
    expect(row(fixture, "read_page").getAttribute("aria-label")).toBe(
      "read_page, Tool call, Failed, $0.002, 900ms",
    );

    const top = container.querySelector(".ui-cwfc__top");
    expect(top?.textContent).toContain("Plan the report");
    expect(top?.textContent).toContain("$0.04");
    expect(container.querySelector(".ui-cwfc__flag")?.textContent).toBe("Top");

    // A running sub-agent only spins its leaf calls; its own bar still shows the live state.
    expect(row(fixture, "Researcher").querySelector(".ui-cwfc__state")).toBeNull();
    expect(
      row(fixture, "Researcher").querySelector(".ui-cwfc__bar")?.getAttribute("data-status"),
    ).toBe("running");
  });

  it("switches between cost and tokens, gliding the bars", async () => {
    const onModeChange = vi.fn<(mode: CostMode) => void>();
    const user = userEvent.setup();
    const fixture = mount();
    fixture.componentInstance.onModeChange.subscribe(onModeChange);

    expect(
      [...root(fixture).querySelectorAll("button")]
        .find((item) => item.textContent?.includes("Cost"))
        ?.getAttribute("aria-pressed"),
    ).toBe("true");

    const tokens = [...root(fixture).querySelectorAll("button")].find((item) =>
      item.textContent?.includes("Tokens"),
    )!;
    await user.click(tokens);
    await flush(fixture);

    expect(onModeChange).toHaveBeenCalledWith("tokens");
    expect(root(fixture).querySelector(".ui-cwfc")?.getAttribute("data-mode")).toBe("tokens");
    expect(root(fixture).querySelector(".ui-cwfc")?.hasAttribute("data-switching")).toBe(true);
    expect(tokens.getAttribute("aria-pressed")).toBe("true");
    expect(row(fixture, "Plan the report").getAttribute("aria-label")).toMatch(
      /^Plan the report, .*5\.1k tokens/,
    );
  });

  it("draws the ticks and the bars from the data", () => {
    const fixture = mount();
    const container = root(fixture);
    const ticks = container.querySelectorAll(".ui-cwfc__tick");
    expect(ticks).toHaveLength(2);
    expect(ticks[0]?.hasAttribute("data-zero")).toBe(true);
    expect(ticks[0]?.textContent).toBe("$0");
    expect(ticks[1]?.textContent).toBe("$0.05");
    expect(ticks[1]?.getAttribute("style")).toContain("--v");

    const bars = [...container.querySelectorAll(".ui-cwfc__bar")];
    expect(bars).toHaveLength(5);
    expect(container.querySelector(".ui-cwfc__bar[data-credit]")).not.toBeNull();
    const planRow = row(fixture, "Plan the report");
    expect(planRow.getAttribute("style")).toContain("--d: 0.044");
    expect(planRow.getAttribute("style")).toContain("--s: 0");
    expect(planRow.getAttribute("style")).toContain("--split: 0");
  });

  it("opens a step's prompt and response with Enter and closes them with Escape", async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const fixture = mount();
    const plan = row(fixture, "Plan the report");
    plan.focus();

    await user.keyboard("{Enter}");
    await flush(fixture);

    const details = root(fixture).querySelector(
      "[role='region'][aria-label='Plan the report details']",
    );
    expect(details?.textContent).toContain("Write a report on LLM API prices");
    expect(details?.textContent).toContain("3. Review");
    expect(plan.getAttribute("aria-selected")).toBe("true");

    await user.keyboard("{Escape}");
    await flush(fixture);
    expect(
      root(fixture)
        .querySelector("[role='region'][aria-label='Plan the report details']")
        ?.hasAttribute("data-closing"),
    ).toBe(true);

    vi.advanceTimersByTime(300);
    fixture.detectChanges();
    expect(
      root(fixture).querySelector("[role='region'][aria-label='Plan the report details']"),
    ).toBeNull();
    expect(document.activeElement).toBe(plan);
  });

  it("shows the running hint until a step's output arrives", () => {
    const fixture = mount({ defaultOpenId: "research" });
    const details = root(fixture).querySelector("[role='region'][aria-label='Researcher details']");
    expect(details?.textContent).toContain("Task");
    expect(details?.textContent).toContain("Still working…");
    expect(details?.querySelector("p")?.textContent?.trim()).toBe("–");
  });

  it("moves between rows with the arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const plan = row(fixture, "Plan the report");
    plan.focus();

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(row(fixture, "Researcher"));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(row(fixture, "Cache credit"));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(row(fixture, "read_page"));
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(plan);
  });

  it("folds and opens a sub-agent with the arrow keys", async () => {
    const user = userEvent.setup();
    const onCollapsedChange = vi.fn<(ids: string[]) => void>();
    const fixture = mount();
    fixture.componentInstance.onCollapsedChange.subscribe(onCollapsedChange);
    const research = row(fixture, "Researcher");
    research.focus();

    await user.keyboard("{ArrowLeft}");
    await flush(fixture);
    expect(onCollapsedChange).toHaveBeenCalledWith(["research"]);
    expect(research.getAttribute("aria-expanded")).toBe("false");
    expect(research.hasAttribute("data-folded")).toBe(true);
    expect(root(fixture).querySelectorAll(".ui-cwfc__item[data-hidden]")).toHaveLength(2);
    expect(root(fixture).querySelector(".ui-cwfc__more")?.textContent).toBe("+2");
    expect(
      root(fixture).querySelector(".ui-cwfc__row[aria-hidden='true']")?.getAttribute("data-kind"),
    ).toBe("tool");

    await user.keyboard("{ArrowRight}");
    await flush(fixture);
    expect(research.getAttribute("aria-expanded")).toBe("true");
    expect(root(fixture).querySelectorAll(".ui-cwfc__item[data-hidden]")).toHaveLength(0);
  });

  it("unfolds, opens and focuses the most expensive step on demand", async () => {
    const user = userEvent.setup();
    const fixture = mount({ defaultCollapsed: ["research"] });
    expect(root(fixture).querySelectorAll(".ui-cwfc__item[data-hidden]")).toHaveLength(2);

    await user.click(root(fixture).querySelector(".ui-cwfc__top")!);
    await flush(fixture);

    const plan = row(fixture, "Plan the report");
    expect(plan.getAttribute("aria-selected")).toBe("true");
    expect(
      root(fixture).querySelector("[role='region'][aria-label='Plan the report details']"),
    ).not.toBeNull();
    expect(document.activeElement).toBe(plan);
  });

  it("ignores agents when picking the most expensive step", () => {
    const fixture = TestBed.createComponent(CostWaterfall);
    fixture.componentRef.setInput("steps", [
      { id: "boss", name: "Researcher", kind: "agent", status: "done", cost: 0.5 },
    ]);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(root(fixture).querySelector(".ui-cwfc__top")).toBeNull();
    expect([...root(fixture).querySelectorAll(".ui-cwfc__stat")][2]?.textContent).toContain("–");
  });

  it("shows a failed step's error and its tokens as dashes when they are missing", () => {
    const fixture = mount({ defaultOpenId: "s2" });

    expect(
      root(fixture).querySelector("[role='region'][aria-label='read_page details']")?.textContent,
    ).toContain("404 — page moved");
    const failed = row(fixture, "read_page");
    expect(failed.getAttribute("data-status")).toBe("failed");
    expect(failed.querySelector('[data-col="in"]')?.textContent?.trim()).toBe("–");
    expect(failed.querySelector('[data-col="out"]')?.textContent?.trim()).toBe("–");
    expect(failed.querySelector(".ui-cwfc__state")?.getAttribute("data-status")).toBe("failed");

    expect(failed.querySelector(".ui-cwfc__bar")?.getAttribute("data-status")).toBe("failed");
  });

  it("renders an empty state when the run has no steps", () => {
    const fixture = mount({ steps: [] });
    expect((root(fixture).querySelector(".ui-cwfc__empty")?.textContent ?? "").trim()).toBe(
      "No steps in this run",
    );
    expect(root(fixture).querySelector(".ui-cwfc__rows")?.hasAttribute("hidden")).toBe(true);
    expect(root(fixture).querySelector(".ui-cwfc__top")).toBeNull();
  });

  it("scrolls the rows past maxHeight", () => {
    const fixture = mount({ maxHeight: 180 });
    const rows = root(fixture).querySelector<HTMLElement>(".ui-cwfc__rows");
    expect(rows?.hasAttribute("data-scroll")).toBe(true);
    expect(rows?.style.maxHeight).toBe("180px");
  });
});
