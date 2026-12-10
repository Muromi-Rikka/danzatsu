import { fireEvent, screen, within } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { DelegateBoard, type DelegateAgent, type DelegateTask } from "./delegate-board";

const NOW = 1_700_000_000_000;

const AGENTS: DelegateAgent[] = [
  { id: "scout", name: "Scout", model: "Haiku", current: 6, rate: 0.02 },
  { id: "writer", name: "Writer", model: "Sonnet", current: 2, rate: 0.05 },
];

const TASKS: DelegateTask[] = [
  { id: "t1", title: "Write release notes", estimate: 12, tools: ["github"] },
  { id: "t2", title: "Audit dependencies", estimate: 20, agentId: "scout" },
  { id: "t3", title: "Draft the changelog", estimate: 8 },
];

describe("DelegateBoard", () => {
  it("splits tasks into unassigned and per-agent queues", () => {
    render(DelegateBoard, { props: { agents: AGENTS, tasks: TASKS, now: NOW } });
    expect(screen.getByRole("region", { name: /^Unassigned/ })).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Scout's queue" })).toHaveTextContent(
      "Audit dependencies",
    );
    expect(
      within(screen.getByRole("list", { name: "Writer's queue" })).queryByRole("listitem"),
    ).toBeNull();
    expect(screen.getByRole("switch", { name: "Auto" })).toHaveAttribute("aria-checked", "false");
  });

  it("hands a task to an agent with its number", async () => {
    const user = userEvent.setup();
    render(DelegateBoard, { props: { agents: AGENTS, tasks: TASKS, now: NOW } });
    screen.getByRole("button", { name: /Write release notes/ }).focus();
    await user.keyboard("2");
    expect(screen.getByRole("list", { name: "Writer's queue" })).toHaveTextContent(
      "Write release notes",
    );
  });

  it("reports hand-offs instead of owning them when onAssign is given", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn<(taskId: string, agentId: string | null) => void>();
    render(DelegateBoard, { props: { agents: AGENTS, tasks: TASKS, now: NOW, onAssign } });
    screen.getByRole("button", { name: /Write release notes/ }).focus();
    await user.keyboard("2");
    expect(onAssign).toHaveBeenCalledWith("t1", "writer");
    expect(
      within(screen.getByRole("list", { name: "Writer's queue" })).queryByRole("listitem"),
    ).toBeNull();
  });

  it("picks a task up with Enter and places it with Enter after arrowing", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn<(taskId: string, agentId: string | null) => void>();
    render(DelegateBoard, { props: { agents: AGENTS, tasks: TASKS, now: NOW, onAssign } });
    const task = screen.getByRole("button", { name: /Draft the changelog/ });
    task.focus();
    await user.keyboard("{Enter}");
    expect(task).toHaveAttribute("data-picked", "");
    await user.keyboard("{ArrowDown}");
    expect(task).toHaveAttribute("data-picked", "");
    await user.keyboard("{Enter}");
    expect(onAssign).toHaveBeenCalledWith("t3", "writer");
  });

  it("puts a picked-up task back with Escape", async () => {
    const user = userEvent.setup();
    const onAssign = vi.fn<(taskId: string, agentId: string | null) => void>();
    render(DelegateBoard, { props: { agents: AGENTS, tasks: TASKS, now: NOW, onAssign } });
    const task = screen.getByRole("button", { name: /Draft the changelog/ });
    task.focus();
    await user.keyboard("{Enter}");
    expect(task).toHaveAttribute("data-picked", "");
    await user.keyboard("{Escape}");
    expect(task).not.toHaveAttribute("data-picked");
    expect(onAssign).not.toHaveBeenCalled();
  });

  it("auto hands unassigned tasks to the least busy agent", async () => {
    vi.useFakeTimers();
    const onAssign = vi.fn<(taskId: string, agentId: string | null) => void>();
    render(DelegateBoard, {
      props: { agents: AGENTS, tasks: TASKS, now: NOW, defaultMode: "auto", onAssign },
    });
    await vi.advanceTimersByTimeAsync(1100);
    await nextTick();
    expect(onAssign).toHaveBeenCalledWith("t1", "writer");
    vi.useRealTimers();
  });

  it("previews the suggested hand-off on the agent", () => {
    render(DelegateBoard, {
      props: {
        agents: AGENTS,
        tasks: TASKS,
        now: NOW,
        suggestion: { taskId: "t3", agentId: "scout" },
      },
    });
    const tag = screen.getByText(/^\+8m until/, { selector: '[data-kind="preview"]' });
    expect(tag).toHaveAttribute("data-kind", "preview");
    expect(tag.closest("li")).toHaveAttribute("data-target", "");
    expect(screen.getByText("+$0.16")).toBeInTheDocument();
  });

  it("folds queues past three into a tooltip chip", () => {
    const many: DelegateTask[] = [
      { id: "a", title: "One", estimate: 5, agentId: "scout" },
      { id: "b", title: "Two", estimate: 6, agentId: "scout" },
      { id: "c", title: "Three", estimate: 7, agentId: "scout" },
      { id: "d", title: "Four", estimate: 8, agentId: "scout" },
      { id: "e", title: "Five", estimate: 9, agentId: "scout" },
    ];
    render(DelegateBoard, { props: { agents: AGENTS, tasks: many, now: NOW } });
    const queue = screen.getByRole("list", { name: "Scout's queue" });
    expect(within(queue).getByRole("button", { name: "+2" })).toBeInTheDocument();
    expect(within(queue).getByRole("tooltip")).toHaveTextContent("Four");
    expect(within(queue).getByRole("tooltip")).toHaveTextContent("Five");
    expect(within(queue).getAllByRole("button")).toHaveLength(4);
  });

  it("shows the empty state when nothing waits", () => {
    const idle: DelegateAgent[] = [{ id: "scout", name: "Scout", rate: 0.02 }];
    render(DelegateBoard, { props: { agents: idle, tasks: [], now: NOW } });
    expect(screen.getByText("Everything is handed out")).toBeInTheDocument();
    expect(screen.getByText("Free", { selector: ".ui-dbc__tag" })).toBeInTheDocument();
  });

  it("marks a long pile so it scrolls", () => {
    const many: DelegateTask[] = Array.from({ length: 13 }, (_, index) => ({
      id: `long-${index}`,
      title: `Task ${index + 1}`,
      estimate: 5,
    }));
    const mounted = render(DelegateBoard, {
      props: { agents: AGENTS, tasks: many, now: NOW },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-dbc__tasks")).toHaveAttribute("data-long", "");
  });

  it("lifts a ghost card while a task is dragged", async () => {
    const mounted = render(DelegateBoard, {
      props: { agents: AGENTS, tasks: TASKS, now: NOW },
    });
    const container = mounted.container;
    const task = screen.getByRole("button", { name: /Write release notes/ });
    await fireEvent.pointerDown(task, {
      clientX: 10,
      clientY: 10,
      button: 0,
      pointerType: "mouse",
    });
    await fireEvent.pointerMove(window, { clientX: 60, clientY: 40 });
    await nextTick();
    const root = container.querySelector(".ui-dbc");
    expect(root).toHaveAttribute("data-dragging", "");
    const ghost = container.querySelector(".ui-dbc__ghost");
    expect(ghost).toBeInTheDocument();
    expect(ghost).toHaveTextContent("Write release notes");
    await fireEvent.pointerUp(window, { clientX: 60, clientY: 40 });
    await nextTick();
    expect(container.querySelector(".ui-dbc__ghost")).toBeNull();
    expect(root).not.toHaveAttribute("data-dragging");
  });

  it("shows a spend that rounds below a cent", () => {
    const cheap: DelegateAgent[] = [{ id: "scout", name: "Scout", rate: 0.001 }];
    const tasks: DelegateTask[] = [{ id: "tiny", title: "Tiny", estimate: 1, agentId: "scout" }];
    const mounted = render(DelegateBoard, { props: { agents: cheap, tasks, now: NOW } });

    expect(mounted.container.querySelector(".ui-dbc__spend")).toHaveTextContent("$0.00 in queues");
  });
});
