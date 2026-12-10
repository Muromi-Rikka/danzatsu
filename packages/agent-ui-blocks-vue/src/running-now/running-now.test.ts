import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RunningNow, type RunningTask } from "./running-now";

const tasks: RunningTask[] = [
  {
    id: "a",
    title: "Refactor auth",
    step: "Rewriting middleware",
    done: 3,
    total: 8,
    state: "running",
  },
  {
    id: "b",
    title: "Migrate schema",
    step: "Waiting on review",
    done: 4,
    total: 4,
    state: "needs-you",
  },
  { id: "c", title: "Update docs", step: "Paused", done: 1, total: 3, state: "paused" },
];

const trigger = (): HTMLElement => screen.getByRole("button", { name: /Background tasks/ });
const row = (title: string): HTMLElement =>
  screen.getByRole("button", { name: new RegExp(`^${title} – `) });

async function opened(act: () => Promise<unknown>): Promise<void> {
  trigger().focus();
  await act();
  await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
  await waitFor(() => expect(trigger()).toHaveAttribute("aria-expanded", "true"));
}

describe("RunningNow", () => {
  it("summarises counts on the trigger and lists tasks when opened", async () => {
    const user = userEvent.setup();
    render(RunningNow, { props: { tasks } });

    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).toHaveAttribute("aria-haspopup", "dialog");
    expect(trigger()).toHaveAccessibleName(/1 running/);
    expect(trigger()).toHaveAccessibleName(/needs you/);
    expect(trigger()).toHaveAccessibleName(/1 paused/);

    await opened(() => user.click(trigger()));
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(trigger()).toHaveAttribute("aria-controls", screen.getByRole("dialog").id);
    expect(screen.getByRole("dialog", { name: "Background tasks" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(row("Refactor auth")).toHaveAccessibleName(/3 of 8 steps/);
    expect(row("Migrate schema")).toHaveAccessibleName(/Needs you/);
  });

  it("opens from the trigger with Enter and lands on the first task", async () => {
    const user = userEvent.setup();
    render(RunningNow, { props: { tasks } });

    trigger().focus();
    await user.keyboard("{Enter}");

    await waitFor(() => expect(screen.getByRole("dialog")).toBeInTheDocument());
    await waitFor(() => expect(document.activeElement).toBe(row("Refactor auth")));
  });

  it("opens with ArrowDown on the first task and ArrowUp on the last", async () => {
    const user = userEvent.setup();
    render(RunningNow, { props: { tasks } });

    await opened(() => user.keyboard("{ArrowDown}"));
    await waitFor(() => expect(document.activeElement).toBe(row("Refactor auth")));

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { hidden: true })).toHaveAttribute("hidden");
    await waitFor(() => expect(document.activeElement).toBe(trigger()));

    await user.keyboard("{ArrowUp}");
    await waitFor(() => expect(document.activeElement).toBe(row("Update docs")));
  });

  it("moves between tasks with the arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    render(RunningNow, { props: { tasks } });
    await opened(() => user.keyboard("{ArrowDown}"));
    await waitFor(() => expect(document.activeElement).toBe(row("Refactor auth")));

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(row("Migrate schema"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(row("Update docs"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(row("Refactor auth"));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(row("Update docs"));
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(row("Refactor auth"));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(row("Update docs"));
  });

  it("tabs from a task to its own action and on to the next task", async () => {
    const user = userEvent.setup();
    render(RunningNow, { props: { tasks } });
    await opened(() => user.keyboard("{ArrowDown}"));
    await waitFor(() => expect(document.activeElement).toBe(row("Refactor auth")));

    await user.tab();
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("button", { name: "Pause Refactor auth" }),
      ),
    );
    await user.tab();
    await waitFor(() => expect(document.activeElement).toBe(row("Migrate schema")));
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(RunningNow, { props: { tasks } });
    await opened(() => user.keyboard("{ArrowDown}"));

    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(document.activeElement).toBe(trigger());
  });

  it("closes when the pointer goes down outside", async () => {
    const user = userEvent.setup();
    render(RunningNow, { props: { tasks } });
    await opened(() => user.click(trigger()));

    await user.click(document.body);

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("targets tasks from the row controls and keeps focus on them", async () => {
    const user = userEvent.setup();
    const onPause = vi.fn();
    const onResume = vi.fn();
    const onOpen = vi.fn();
    render(RunningNow, { props: { tasks, onPause, onResume, onOpen } });

    await opened(() => user.click(trigger()));
    const pause = screen.getByRole("button", { name: "Pause Refactor auth" });
    await user.click(pause);
    expect(onPause).toHaveBeenCalledWith("a");
    expect(document.activeElement).toBe(pause);

    const resume = screen.getByRole("button", { name: "Resume Update docs" });
    await user.click(resume);
    expect(onResume).toHaveBeenCalledWith("c");
    expect(document.activeElement).toBe(resume);

    await user.click(screen.getByRole("button", { name: /Open Migrate schema/ }));
    expect(onOpen).toHaveBeenCalledWith("b");

    await user.click(row("Refactor auth"));
    expect(onOpen).toHaveBeenLastCalledWith("a");
  });

  it("opens every task from the footer", async () => {
    const user = userEvent.setup();
    const onOpenAll = vi.fn();
    render(RunningNow, { props: { tasks, onOpenAll } });
    await opened(() => user.click(trigger()));

    await user.click(screen.getByRole("button", { name: "Open Tasks" }));

    expect(onOpenAll).toHaveBeenCalledTimes(1);
  });

  it("renders the empty message and the idle summary when nothing is running", async () => {
    const user = userEvent.setup();
    render(RunningNow, { props: { tasks: [] } });

    expect(trigger()).toHaveAccessibleName(/No tasks running/);
    await opened(() => user.click(trigger()));
    expect(screen.getByText("No background tasks")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("marks a paused-only trigger and the data variants", async () => {
    const mounted = render(RunningNow, {
      props: {
        tasks: [{ id: "p", title: "Docs", step: "Paused", done: 1, total: 3, state: "paused" }],
      },
    });
    const container = mounted.container;

    expect(trigger()).toHaveAccessibleName(/1 paused/);
    expect(container.firstElementChild).not.toHaveAttribute("data-both");

    await mounted.rerender({ tasks, align: "start" });
    expect(container.firstElementChild).toHaveAttribute("data-both", "");
    expect(container.firstElementChild).toHaveAttribute("data-align", "start");

    await mounted.rerender({
      tasks: [
        {
          id: "big",
          title: "Crawl",
          step: "Crawling",
          done: 1200,
          total: 2000,
          state: "running",
        },
      ],
    });
    expect(container.firstElementChild).toHaveAttribute("data-long", "");
  });

  it("draws a finished task as a full blue ring without an action button", async () => {
    const user = userEvent.setup();
    const mounted = render(RunningNow, {
      props: {
        tasks: [{ id: "d", title: "Indexed", step: "Done", done: 4, total: 4, state: "done" }],
      },
    });
    const container = mounted.container;

    const rowEl = container.querySelector(".ui-rnc__row");
    expect(rowEl?.querySelector(".ui-rnc__pie")).toHaveStyle({
      strokeDasharray: "12.56637, 12.56637",
    });
    expect(rowEl?.querySelector(".ui-rnc__mark")?.getAttribute("style")).toContain(
      "color: var(--ui-rnc-blue)",
    );
    expect(rowEl?.querySelectorAll("button")).toHaveLength(1);

    await opened(() => user.click(trigger()));
    expect(screen.queryByRole("button", { name: /Pause|Resume|Open/ })).not.toBeInTheDocument();
  });

  it("announces a task that starts needing you or finishes", async () => {
    const mounted = render(RunningNow, { props: { tasks } });
    const live = document.querySelector<HTMLElement>(".ui-rnc__sr")!;

    await mounted.rerender({
      tasks: [tasks[0]!, { ...tasks[2]!, state: "done" as const }, tasks[1]!],
    });

    expect(live.textContent).toBe("Update docs done");
  });

  it("drops the ui classes when unstyled", () => {
    const mounted = render(RunningNow, { props: { unstyled: true, className: "mine" } });

    expect(mounted.container.firstElementChild?.className).toBe("mine");
    expect(mounted.container.firstElementChild).not.toHaveAttribute("data-open");
  });
});
