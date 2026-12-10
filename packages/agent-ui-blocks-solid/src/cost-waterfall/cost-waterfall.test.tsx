import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { CostWaterfall, type CostStep } from "./cost-waterfall";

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

const root = (container: HTMLElement) => container.querySelector(".ui-cwfc");
const row = (name: string) => screen.getByRole("treeitem", { name: new RegExp(`^${name},`) });

describe("CostWaterfall", () => {
  it("renders the tree, adds sub-agents up and marks the most expensive step", () => {
    const { container } = render(() => (
      <CostWaterfall steps={steps} task="Report on LLM API prices" />
    ));
    flush();

    expect(root(container)?.getAttribute("data-mode")).toBe("cost");
    expect(screen.getByRole("tree", { name: "Run cost" })).toBeTruthy();
    expect(row("Plan the report").getAttribute("aria-level")).toBe("1");
    expect(row("Researcher").getAttribute("aria-expanded")).toBe("true");
    expect(row("web_search").getAttribute("aria-level")).toBe("2");
    expect(row("web_search").hasAttribute("aria-expanded")).toBe(false);
    expect(row("web_search").getAttribute("aria-hidden")).toBeNull();

    expect(
      screen.getByRole("treeitem", {
        name: "Plan the report, LLM call, Done, $0.04, 5.1k tokens, 3.0s, most expensive",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("treeitem", {
        name: "Researcher, Sub-agent, Running, $0.01, 160 tokens, 8.5s",
      }),
    ).toBeTruthy();
    expect(
      screen.getByRole("treeitem", {
        name: "read_page, Tool call, Failed, $0.002, 900ms",
      }),
    ).toBeTruthy();

    const top = container.querySelector(".ui-cwfc__top");
    expect(top?.textContent).toContain("Plan the report");
    expect(top?.textContent).toContain("$0.04");
    expect(container.querySelector(".ui-cwfc__flag")?.textContent).toBe("Top");

    // A running sub-agent only spins its leaf calls; its own bar still shows the live state.
    expect(row("Researcher").querySelector(".ui-cwfc__state")).toBeNull();
    expect(row("Researcher").querySelector(".ui-cwfc__bar")?.getAttribute("data-status")).toBe(
      "running",
    );
  });

  it("switches between cost and tokens, gliding the bars", async () => {
    const onModeChange = vi.fn<(mode: "cost" | "tokens") => void>();
    const user = userEvent.setup();
    const { container } = render(() => <CostWaterfall steps={steps} onModeChange={onModeChange} />);

    expect(screen.getByRole("button", { name: "Cost" }).getAttribute("aria-pressed")).toBe("true");

    await user.click(screen.getByRole("button", { name: "Tokens" }));
    flush();

    expect(onModeChange).toHaveBeenCalledWith("tokens");
    expect(root(container)?.getAttribute("data-mode")).toBe("tokens");
    expect(root(container)?.hasAttribute("data-switching")).toBe(true);
    expect(screen.getByRole("button", { name: "Tokens" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(screen.getByRole("treeitem", { name: /^Plan the report, .*5\.1k tokens/ })).toBeTruthy();
  });

  it("draws the ticks and the bars from the data", () => {
    const { container } = render(() => <CostWaterfall steps={steps} />);
    flush();
    const ticks = container.querySelectorAll(".ui-cwfc__tick");
    expect(ticks).toHaveLength(2);
    expect(ticks[0]?.hasAttribute("data-zero")).toBe(true);
    expect(ticks[0]?.textContent).toBe("$0");
    expect(ticks[1]?.textContent).toBe("$0.05");
    expect(ticks[1]?.getAttribute("style")).toContain("--v");

    const bars = [...container.querySelectorAll<HTMLElement>(".ui-cwfc__bar")];
    expect(bars).toHaveLength(5);
    const credit = container.querySelector(".ui-cwfc__bar[data-credit]");
    expect(credit).toBeTruthy();
    const planRow = row("Plan the report");
    expect(planRow.getAttribute("style")).toContain("--d: 0.044");
    expect(planRow.getAttribute("style")).toContain("--s: 0");
    expect(planRow.getAttribute("style")).toContain("--split: 0");
  });

  it("opens a step's prompt and response with Enter and closes them with Escape", async () => {
    const user = userEvent.setup();
    render(() => <CostWaterfall steps={steps} />);
    flush();
    const plan = row("Plan the report");
    plan.focus();

    await user.keyboard("{Enter}");
    flush();
    const details = screen.getByRole("region", { name: "Plan the report details" });
    expect(details.textContent).toContain("Write a report on LLM API prices");
    expect(details.textContent).toContain("3. Review");
    expect(plan.getAttribute("aria-selected")).toBe("true");

    await user.keyboard("{Escape}");
    flush();
    expect(
      screen.getByRole("region", { name: "Plan the report details" }).hasAttribute("data-closing"),
    ).toBe(true);
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: "Plan the report details" })).toBeNull();
    });
    expect(document.activeElement).toBe(plan);
  });

  it("shows the running hint until a step's output arrives", () => {
    render(() => <CostWaterfall steps={steps} defaultOpenId="research" />);
    flush();
    const details = screen.getByRole("region", { name: "Researcher details" });
    expect(details.textContent).toContain("Task");
    expect(details.textContent).toContain("Still working…");
    expect(details.querySelector("p")?.textContent).toBe("–");
  });

  it("moves between rows with the arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    render(() => <CostWaterfall steps={steps} />);
    flush();
    const plan = row("Plan the report");
    plan.focus();

    await user.keyboard("{ArrowDown}");
    flush();
    expect(document.activeElement).toBe(row("Researcher"));
    await user.keyboard("{End}");
    flush();
    expect(document.activeElement).toBe(row("Cache credit"));
    await user.keyboard("{ArrowUp}");
    flush();
    expect(document.activeElement).toBe(row("read_page"));
    await user.keyboard("{Home}");
    flush();
    expect(document.activeElement).toBe(plan);
  });

  it("folds and opens a sub-agent with the arrow keys", async () => {
    const user = userEvent.setup();
    const onCollapsedChange = vi.fn<(ids: string[]) => void>();
    const { container } = render(() => (
      <CostWaterfall steps={steps} onCollapsedChange={onCollapsedChange} />
    ));
    flush();
    const research = row("Researcher");
    research.focus();

    await user.keyboard("{ArrowLeft}");
    flush();
    expect(onCollapsedChange).toHaveBeenCalledWith(["research"]);
    expect(research.getAttribute("aria-expanded")).toBe("false");
    expect(research.hasAttribute("data-folded")).toBe(true);
    expect(container.querySelectorAll(".ui-cwfc__item[data-hidden]")).toHaveLength(2);
    expect(container.querySelector(".ui-cwfc__more")?.textContent).toBe("+2");
    expect(
      container.querySelector(".ui-cwfc__row[aria-hidden='true']")?.getAttribute("data-kind"),
    ).toBe("tool");

    await user.keyboard("{ArrowRight}");
    flush();
    expect(research.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelectorAll(".ui-cwfc__item[data-hidden]")).toHaveLength(0);
  });

  it("unfolds, opens and focuses the most expensive step on demand", async () => {
    const user = userEvent.setup();
    const { container } = render(() => (
      <CostWaterfall steps={steps} defaultCollapsed={["research"]} />
    ));
    flush();
    expect(container.querySelectorAll(".ui-cwfc__item[data-hidden]")).toHaveLength(2);

    await user.click(screen.getByRole("button", { name: /Plan the report/ }));
    flush();
    const plan = row("Plan the report");
    expect(plan.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("region", { name: "Plan the report details" })).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(plan));
  });

  it("ignores agents when picking the most expensive step", () => {
    const { container } = render(() => (
      <CostWaterfall
        steps={[{ id: "boss", name: "Researcher", kind: "agent", status: "done", cost: 0.5 }]}
      />
    ));
    flush();
    expect(screen.queryByRole("button", { name: /Researcher/ })).toBeNull();
    expect(container.querySelectorAll(".ui-cwfc__stat")[2]?.textContent).toContain("–");
  });

  it("shows a failed step's error and its tokens as dashes when they are missing", () => {
    render(() => <CostWaterfall steps={steps} defaultOpenId="s2" />);
    flush();

    expect(screen.getByRole("region", { name: "read_page details" }).textContent).toContain(
      "404 — page moved",
    );
    const failed = row("read_page");
    expect(failed.getAttribute("data-status")).toBe("failed");
    expect(failed.querySelector('[data-col="in"]')?.textContent).toBe("–");
    expect(failed.querySelector('[data-col="out"]')?.textContent).toBe("–");
    expect(failed.querySelector(".ui-cwfc__state")?.getAttribute("data-status")).toBe("failed");

    const failedBar = failed.querySelector(".ui-cwfc__bar");
    expect(failedBar?.getAttribute("data-status")).toBe("failed");
  });

  it("renders an empty state when the run has no steps", () => {
    const { container } = render(() => <CostWaterfall steps={[]} />);
    flush();
    expect(container.querySelector(".ui-cwfc__empty")?.textContent).toBe("No steps in this run");
    expect(screen.queryByRole("tree")).toBeNull();
    expect(screen.queryByRole("button", { name: /most expensive/i })).toBeNull();
  });

  it("scrolls the rows past maxHeight", () => {
    const { container } = render(() => <CostWaterfall steps={steps} maxHeight={180} />);
    flush();
    const rows = container.querySelector<HTMLElement>(".ui-cwfc__rows");
    expect(rows?.hasAttribute("data-scroll")).toBe(true);
    expect(rows?.style.maxHeight).toBe("180px");
  });
});
