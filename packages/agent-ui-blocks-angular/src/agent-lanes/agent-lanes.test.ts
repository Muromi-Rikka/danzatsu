import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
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

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AgentLanes> {
  const fixture = TestBed.createComponent(AgentLanes);
  fixture.componentRef.setInput("agents", agents);
  fixture.componentRef.setInput("tasks", tasks);
  fixture.componentRef.setInput("now", NOW);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentLanes>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function block(fixture: ComponentFixture<AgentLanes>, title: string): HTMLElement {
  const match = [...root(fixture).querySelectorAll<HTMLElement>(".ui-alc__block")].find((item) =>
    (item.getAttribute("aria-label") ?? "").includes(title),
  );
  expect(match, `block "${title}"`).toBeDefined();
  return match!;
}

describe("AgentLanes", () => {
  it("casts every block onto the window in proportion to its time", () => {
    const fixture = mount();
    expect(root(fixture).querySelector('ul[aria-label="Researcher\'s tasks"]')).not.toBeNull();
    expect(root(fixture).querySelector('ul[aria-label="Writer\'s tasks"]')).not.toBeNull();
    const first = block(fixture, "Collect the sources").closest<HTMLElement>(".ui-alc__slot");
    const second = block(fixture, "Read the filings").closest<HTMLElement>(".ui-alc__slot");
    if (!first || !second) throw new Error("slots not found");
    expect(Number.parseFloat(first.style.left)).toBeCloseTo(20, 1);
    expect(Number.parseFloat(first.style.width)).toBeCloseTo(13.3333, 1);
    expect(Number.parseFloat(second.style.left)).toBeCloseTo(70, 1);
    expect(Number.parseFloat(second.style.width)).toBeCloseTo(30, 1);
  });

  it("names the agent, the task, the state and the time on every block", () => {
    const fixture = mount();
    expect(block(fixture, "Draft the summary").getAttribute("aria-label")).toBe(
      "Writer: Draft the summary – Needs you, 18m",
    );
    expect(block(fixture, "Collect the sources").getAttribute("aria-label")).toBe(
      "Researcher: Collect the sources – Done, took 4m",
    );
    expect(root(fixture).textContent).toContain("1 running");
    expect(root(fixture).textContent).toContain("1 needs you");
    expect(root(fixture).textContent).toContain("Last 30m");
    expect(root(fixture).querySelectorAll(".ui-alc__tick")).toHaveLength(5);
  });

  it("moves the agent tag between Idle, running and waiting", () => {
    const fixture = mount();
    const who = root(fixture).querySelectorAll<HTMLElement>(".ui-alc__who");
    expect(who[0]!.dataset.state).toBe("running");
    expect(who[0]!.querySelector(".ui-alc__state")?.hasAttribute("data-show")).toBe(false);
    expect(who[1]!.dataset.state).toBe("waiting");
    expect(who[1]!.querySelector(".ui-alc__state")?.textContent).toBe("Needs you");
  });

  it("draws a live hand-off from the block that names its next task", () => {
    const fixture = mount();
    const live = root(fixture).querySelector(".ui-alc__curves path[data-live]");
    expect(live).not.toBeNull();
    expect(live?.getAttribute("d")).toMatch(/^M [\d.]+ 24 C [\d.]+ 24, [\d.]+ 24, [\d.]+ 24$/);
  });

  it("fades every lane except the highlighted one", () => {
    const fixture = mount({ highlight: "writer" });
    const lanes = [...root(fixture).querySelectorAll<HTMLElement>(".ui-alc__lane")];
    const writer = lanes.find((lane) => lane.getAttribute("aria-label") === "Writer's tasks");
    const researcher = lanes.find(
      (lane) => lane.getAttribute("aria-label") === "Researcher's tasks",
    );
    expect(writer?.dataset.faded).toBeUndefined();
    expect(researcher?.dataset.faded).toBe("");
  });

  it("tabs from block to block and opens a finished block with Enter", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const first = block(fixture, "Collect the sources");
    first.focus();
    await user.tab();
    expect(document.activeElement).toBe(block(fixture, "Read the filings"));
    first.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(first.getAttribute("aria-expanded")).toBe("true");
    const tip = root(fixture).querySelector(".ui-alc__tip");
    expect(tip?.textContent).toContain("Read 12 sources");
    expect(tip?.textContent).toContain("Done · 4m");
    expect(tip?.getAttribute("data-slot")).toBe("popover-content");
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-alc__tip")).toBeNull();
    expect(document.activeElement).toBe(first);
  });

  it("opens the decision on a waiting block and reports the answer to the caller", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const fixture = mount();
    expect(block(fixture, "Draft the summary").getAttribute("aria-expanded")).toBe("false");
    const waiting = block(fixture, "Draft the summary");
    await user.click(waiting);
    fixture.detectChanges();
    expect(waiting.getAttribute("aria-expanded")).toBe("true");
    const dialog = root(fixture).querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog?.getAttribute("aria-label")).toBe("Decide: Draft the summary");
    expect(dialog?.textContent).toContain("Publish or hold?");
    expect(document.activeElement).toBe(
      [...root(fixture).querySelectorAll<HTMLElement>("button")].find(
        (item) => item.textContent?.trim() === "Approve",
      ),
    );
    fixture.componentInstance.onApprove.subscribe(onApprove);
    await user.click(
      [...root(fixture).querySelectorAll<HTMLElement>("button")].find(
        (item) => item.textContent?.trim() === "Approve",
      )!,
    );
    fixture.detectChanges();
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ id: "t3" }));
    expect(root(fixture).querySelector('[role="dialog"]')).toBeNull();
  });

  it("moves a waiting task itself when no handler is given", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    expect(root(fixture).querySelector(".ui-alc__sr")?.textContent).toBe("1 task need you");
    await user.click(block(fixture, "Draft the summary"));
    fixture.detectChanges();
    const reject = [...root(fixture).querySelectorAll<HTMLElement>("button")].find(
      (item) => item.textContent?.trim() === "Reject",
    );
    await user.click(reject!);
    fixture.detectChanges();
    const failed = block(fixture, "Draft the summary");
    expect(failed.getAttribute("data-status")).toBe("failed");
    expect(failed.getAttribute("aria-label")).toContain("Failed");
    expect(root(fixture).querySelector(".ui-alc__sr")?.textContent).toBe("1 running");
  });

  it("shows the open tooltip only for the block that was opened", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const first = block(fixture, "Collect the sources");
    const second = block(fixture, "Read the filings");
    await user.click(first);
    fixture.detectChanges();
    expect(first.getAttribute("data-open")).toBe("");
    expect(first.getAttribute("aria-expanded")).toBe("true");
    expect(second.getAttribute("aria-expanded")).toBe("false");
    expect(second.hasAttribute("data-open")).toBe(false);
    await user.click(first);
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-alc__tip")).toBeNull();
  });
});
