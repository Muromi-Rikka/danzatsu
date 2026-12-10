import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { AgentLanes, type LaneAgent, type LaneTask } from "./agent-lanes";

const MIN = 60_000;
const NOW = 1_800_000_000_000;

const agents: LaneAgent[] = [
  { id: "research", name: "Researcher", model: "Opus 5.5" },
  { id: "writer", name: "Writer", model: "Sonnet 5.5" },
];

const tasks: LaneTask[] = [
  {
    id: "t1",
    agentId: "research",
    title: "Collect the sources",
    status: "done",
    start: NOW - 24 * MIN,
    end: NOW - 20 * MIN,
    relayTo: "t2",
    summary: ["Read 12 sources"],
  },
  {
    id: "t2",
    agentId: "research",
    title: "Read the filings",
    status: "running",
    start: NOW - 9 * MIN,
  },
  {
    id: "t3",
    agentId: "writer",
    title: "Draft the summary",
    status: "waiting",
    start: NOW - 18 * MIN,
    ask: "Publish or hold?",
  },
];

function block(title: string): HTMLElement {
  return screen.getByRole("button", { name: new RegExp(title) });
}

describe("AgentLanes", () => {
  it("casts every block onto the window in proportion to its time", () => {
    render(() => <AgentLanes agents={agents} tasks={tasks} now={NOW} />);
    flush();
    expect(screen.getByRole("list", { name: "Researcher's tasks" })).toBeTruthy();
    expect(screen.getByRole("list", { name: "Writer's tasks" })).toBeTruthy();
    const first = block("Collect the sources").closest<HTMLElement>(".ui-alc__slot");
    const second = block("Read the filings").closest<HTMLElement>(".ui-alc__slot");
    if (!first || !second) throw new Error("slots not found");
    expect(Number.parseFloat(first.style.left)).toBeCloseTo(20, 1);
    expect(Number.parseFloat(first.style.width)).toBeCloseTo(13.3333, 1);
    expect(Number.parseFloat(second.style.left)).toBeCloseTo(70, 1);
    expect(Number.parseFloat(second.style.width)).toBeCloseTo(30, 1);
  });

  it("names the agent, the task, the state and the time on every block", () => {
    render(() => <AgentLanes agents={agents} tasks={tasks} now={NOW} />);
    flush();
    expect(
      screen.getByRole("button", { name: "Writer: Draft the summary – Needs you, 18m" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Researcher: Collect the sources – Done, took 4m" }),
    ).toBeTruthy();
    expect(screen.getByText("1 running")).toBeTruthy();
    expect(screen.getByText("1 needs you")).toBeTruthy();
    expect(screen.getByText("Last 30m")).toBeTruthy();
    expect(document.querySelectorAll(".ui-alc__tick")).toHaveLength(5);
  });

  it("moves the agent tag between Idle, running and waiting", () => {
    render(() => <AgentLanes agents={agents} tasks={tasks} now={NOW} />);
    flush();
    const research = document.querySelector<HTMLElement>(".ui-alc__who");
    const writer = document.querySelectorAll<HTMLElement>(".ui-alc__who")[1];
    if (!research || !writer) throw new Error("who rows not found");
    expect(research.dataset.state).toBe("running");
    expect(research.querySelector(".ui-alc__state")?.getAttribute("data-show")).toBeNull();
    expect(writer.dataset.state).toBe("waiting");
    expect(writer.querySelector(".ui-alc__state")?.textContent).toBe("Needs you");
  });

  it("draws a live hand-off from the block that names its next task", () => {
    render(() => <AgentLanes agents={agents} tasks={tasks} now={NOW} />);
    flush();
    const live = document.querySelector(".ui-alc__curves path[data-live]");
    expect(live).not.toBeNull();
    expect(live?.getAttribute("d")).toMatch(/^M [\d.]+ 24 C [\d.]+ 24, [\d.]+ 24, [\d.]+ 24$/);
  });

  it("fades every lane except the highlighted one", () => {
    render(() => <AgentLanes agents={agents} tasks={tasks} now={NOW} highlight="writer" />);
    flush();
    const lanes = screen.getAllByRole("list", { name: /'s tasks$/ });
    expect(
      lanes.find((lane) => lane.getAttribute("aria-label") === "Writer's tasks")?.dataset.faded,
    ).toBeUndefined();
    expect(
      lanes.find((lane) => lane.getAttribute("aria-label") === "Researcher's tasks")?.dataset.faded,
    ).toBe("");
  });

  it("tabs from block to block and opens a finished block with Enter", async () => {
    const user = userEvent.setup();
    render(() => <AgentLanes agents={agents} tasks={tasks} now={NOW} />);
    flush();
    block("Collect the sources").focus();
    await user.tab();
    expect(document.activeElement).toBe(block("Read the filings"));
    block("Collect the sources").focus();
    await user.keyboard("{Enter}");
    flush();
    expect(block("Collect the sources").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("tooltip").textContent).toContain("Read 12 sources");
    expect(screen.getByRole("tooltip").textContent).toContain("Done · 4m");
    expect(screen.getByRole("tooltip").dataset.slot).toBe("popover-content");
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(document.activeElement).toBe(block("Collect the sources"));
  });

  it("opens the decision on a waiting block and reports the answer to the caller", async () => {
    const onApprove = vi.fn<(task: LaneTask) => void>();
    const user = userEvent.setup();
    render(() => <AgentLanes agents={agents} tasks={tasks} now={NOW} onApprove={onApprove} />);
    flush();
    const waiting = block("Draft the summary");
    expect(waiting.getAttribute("aria-expanded")).toBe("false");
    await user.click(waiting);
    flush();
    expect(waiting.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog", { name: "Decide: Draft the summary" }).textContent).toContain(
      "Publish or hold?",
    );
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Approve" }));
    await user.click(screen.getByRole("button", { name: "Approve" }));
    flush();
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ id: "t3" }));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("moves a waiting task itself when no handler is given", async () => {
    const user = userEvent.setup();
    render(() => <AgentLanes agents={agents} tasks={tasks} now={NOW} />);
    flush();
    expect(screen.getByText("1 task need you", { selector: ".ui-alc__sr" })).toBeTruthy();
    await user.click(block("Draft the summary"));
    flush();
    await user.click(screen.getByRole("button", { name: "Reject" }));
    flush();
    const failed = screen.getByRole("button", { name: /Writer: Draft the summary – Failed/ });
    expect(failed.getAttribute("data-status")).toBe("failed");
    expect(screen.queryByText("1 needs you")).toBeNull();
    expect(document.querySelector(".ui-alc__sr")?.textContent).toBe("1 running");
  });

  it("shows the open tooltip only for the block that was opened", async () => {
    const user = userEvent.setup();
    render(() => <AgentLanes agents={agents} tasks={tasks} now={NOW} />);
    flush();
    await user.click(block("Collect the sources"));
    flush();
    expect(block("Collect the sources").getAttribute("data-open")).toBe("");
    expect(block("Collect the sources").getAttribute("aria-expanded")).toBe("true");
    expect(block("Read the filings").getAttribute("aria-expanded")).toBe("false");
    expect(block("Read the filings").getAttribute("data-open")).toBeNull();
    await user.click(block("Collect the sources"));
    flush();
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
});
