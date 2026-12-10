import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { planWeek, ScheduledRuns, type ScheduledTask } from "./scheduled-runs";

const tasks: ScheduledTask[] = [
  { id: "metrics", title: "Weekly metrics report", usage: 40, at: { day: 1, session: 0 } },
  { id: "oauth", title: "Migrate auth to OAuth 2.1", usage: 140, agent: "Claude Code" },
  { id: "flaky", title: "Fix flaky checkout test", usage: 35, agent: "Claude Code" },
];

function live(container: Element): string {
  return container.querySelector(".ui-srn__sr")?.textContent ?? "";
}

describe("planWeek", () => {
  it("splits a task that runs over one session and keeps every piece above the minimum", () => {
    const { parts, stack } = planWeek(tasks, { days: 3, sessions: 3, limit: 100, minPiece: 15 });
    const oauth = parts.filter((part) => part.task.id === "oauth");
    expect(oauth.length).toBe(2);
    expect(oauth.reduce((sum, part) => sum + part.usage, 0)).toBe(140);
    expect(oauth.every((part) => part.usage >= 15)).toBe(true);
    expect(stack.map((task) => task.id)).toEqual([]);
  });

  it("keeps a booked task where it was booked, even when that session is behind now", () => {
    const { parts } = planWeek(tasks, {
      days: 3,
      sessions: 3,
      limit: 100,
      now: { day: 1, session: 2 },
    });
    const metrics = parts.find((part) => part.task.id === "metrics");
    expect(metrics?.day).toBe(1);
    expect(metrics?.session).toBe(0);
  });

  it("never splits a task that fits one session", () => {
    const { parts } = planWeek(tasks, { days: 3, sessions: 3, limit: 100 });
    const flaky = parts.filter((part) => part.task.id === "flaky");
    expect(flaky.length).toBe(1);
    expect(flaky[0]?.usage).toBe(35);
  });

  it("fills the booked session first and runs the rest on", () => {
    const { parts } = planWeek(
      [{ id: "big", title: "Big task", usage: 140, at: { day: 1, session: 0 } }],
      { days: 3, sessions: 3, limit: 100 },
    );
    expect(parts.map((part) => [part.day, part.session, part.usage])).toEqual([
      [1, 0, 100],
      [1, 1, 40],
    ]);
  });

  it("reports tasks with no room as left on the stack", () => {
    const many: ScheduledTask[] = Array.from({ length: 8 }, (_, index) => ({
      id: `t${index}`,
      title: `Task ${index}`,
      usage: 90,
    }));
    const { parts, stack } = planWeek(many, { days: 1, sessions: 1, limit: 100 });
    expect(parts).toHaveLength(1);
    expect(stack.length).toBeGreaterThan(0);
  });
});

describe("ScheduledRuns", () => {
  it("mounts the week grid, the day heads and the stack", () => {
    render(ScheduledRuns, {
      props: { tasks, now: { day: 1, session: 0 }, note: "5-hour sessions" },
    });
    expect(screen.getByRole("grid", { name: "This week" })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "Mon" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Migrate auth to OAuth 2.1/ })).toBeTruthy();
    expect(screen.getByRole("radiogroup", { name: "Scheduling" })).toBeTruthy();
  });

  it("opens a card's details on Enter and closes them again", async () => {
    const user = userEvent.setup();
    render(ScheduledRuns, { props: { tasks, now: { day: 1, session: 0 } } });
    const part = screen.getByRole("button", { name: /Weekly metrics report/ });
    part.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("dialog", { name: "Weekly metrics report" })).toBeTruthy();
    await user.keyboard("{Enter}");
    expect(screen.queryByRole("dialog", { name: "Weekly metrics report" })).toBeNull();
  });

  it("picks a card up, aims it and drops it with the keyboard", async () => {
    const user = userEvent.setup();
    const onPlace = vi.fn();
    const mounted = render(ScheduledRuns, {
      props: {
        tasks: [{ id: "flaky", title: "Fix flaky checkout test", usage: 35, agent: "Claude Code" }],
        now: { day: 0, session: 0 },
        onPlace,
        defaultMode: "manual",
      },
    });
    const container = mounted.container;
    const card = screen.getByRole("button", { name: /Fix flaky checkout test/ });
    card.focus();
    await user.keyboard(" ");
    expect(live(container)).toContain("Picked up Fix flaky checkout test");
    await user.keyboard("{ArrowRight}");
    expect(live(container)).toContain("Tue, 07:00");
    await user.keyboard(" ");
    expect(onPlace).toHaveBeenCalledTimes(1);
    expect(live(container)).toContain("Moved to Tue, 07:00");
    expect(container.querySelector('[data-chip="flaky@3"]')).toBeTruthy();
  });

  it("returns a held card on Escape", async () => {
    const user = userEvent.setup();
    const mounted = render(ScheduledRuns, {
      props: {
        tasks: [{ id: "flaky", title: "Fix flaky checkout test", usage: 35 }],
        now: { day: 0, session: 0 },
        defaultMode: "manual",
      },
    });
    const container = mounted.container;
    screen.getByRole("button", { name: /Fix flaky checkout test/ }).focus();
    await user.keyboard(" ");
    await user.keyboard("{Escape}");
    expect(live(container)).toContain("Cancelled – it's back where it was");
    expect(container.querySelector('[data-held="true"]')).toBeNull();
  });

  it("refuses to pick up a card whose session is already over", async () => {
    const user = userEvent.setup();
    const mounted = render(ScheduledRuns, {
      props: {
        tasks: [
          { id: "metrics", title: "Weekly metrics report", usage: 30, at: { day: 0, session: 0 } },
        ],
        now: { day: 0, session: 1 },
      },
    });
    const container = mounted.container;
    const chip = container.querySelector<HTMLElement>(".ui-srn__chip");
    expect(chip?.dataset.movable).toBeUndefined();
    chip?.focus();
    await user.keyboard(" ");
    expect(container.querySelector('[data-held="true"]')).toBeNull();
    expect(live(container)).toBe("");
  });

  it("switches Auto and Manual with the arrow keys and re-sorts the stack", async () => {
    const user = userEvent.setup();
    const mounted = render(ScheduledRuns, {
      props: { tasks: [{ id: "oauth", title: "Migrate auth", usage: 40 }] },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-srn__chip")).toBeNull();
    const auto = screen.getByRole("radio", { name: "Auto" });
    auto.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Manual" }).getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector(".ui-srn__chip")).toBeNull();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Auto" }).getAttribute("aria-checked")).toBe("true");
    await waitFor(() => expect(container.querySelector(".ui-srn__chip")).toBeTruthy());
  });

  it("fades the tasks of the agents that are not picked", async () => {
    const user = userEvent.setup();
    const mounted = render(ScheduledRuns, {
      props: {
        tasks: [
          {
            id: "metrics",
            title: "Weekly metrics report",
            usage: 40,
            agent: "Claude Code",
            at: { day: 0, session: 0 },
          },
          {
            id: "api",
            title: "Public API reference",
            usage: 30,
            agent: "Codex",
            at: { day: 0, session: 1 },
          },
        ],
        agents: [{ name: "Claude Code" }, { name: "Codex" }],
        now: { day: 0, session: 0 },
      },
    });
    const container = mounted.container;
    await user.click(screen.getByRole("button", { name: "Claude Code" }));
    expect(screen.getByRole("button", { name: "Claude Code" }).getAttribute("aria-pressed")).toBe(
      "true",
    );
    const chips = [...container.querySelectorAll<HTMLElement>(".ui-srn__chip")];
    expect(
      chips.find((chip) => chip.textContent?.includes("Public API reference"))?.dataset.dim,
    ).toBe("true");
    expect(
      chips.find((chip) => chip.textContent?.includes("Weekly metrics report"))?.dataset.dim,
    ).toBeUndefined();
  });

  it("marks the stack as empty once everything is scheduled", () => {
    const mounted = render(ScheduledRuns, {
      props: {
        tasks: [
          { id: "metrics", title: "Weekly metrics report", usage: 30, at: { day: 0, session: 0 } },
        ],
        now: { day: 0, session: 0 },
      },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-srn__empty")?.getAttribute("data-show")).toBe("true");
    expect(container.querySelector(".ui-srn__count")?.textContent).toBe("0");
  });

  it("auto-sorts the stack one card at a time", async () => {
    const mounted = render(ScheduledRuns, {
      props: {
        tasks: [{ id: "oauth", title: "Migrate auth", usage: 40 }],
        autoRun: 5,
        now: { day: 0, session: 0 },
      },
    });
    const container = mounted.container;
    await waitFor(() => expect(container.querySelector(".ui-srn__chip")).toBeTruthy());
    expect(
      container
        .querySelector('[data-card="oauth"]')
        ?.closest(".ui-srn__slot")
        ?.getAttribute("data-gone"),
    ).toBe("true");
  });

  it("marks a task with no room after Auto finishes", async () => {
    const mounted = render(ScheduledRuns, {
      props: {
        tasks: [
          { id: "a", title: "Task A", usage: 90 },
          { id: "b", title: "Task B", usage: 90 },
        ],
        autoRun: 5,
        days: ["Mon"],
        sessions: ["07:00"],
        now: { day: 0, session: 0 },
      },
    });
    const container = mounted.container;
    await waitFor(() => expect(live(container)).toBe("Auto-schedule is done"));
    const stack = container.querySelector('[data-card="b"]');
    expect(stack?.querySelector(".ui-srn__tile-meta")?.textContent).toBe("No room this week");
    expect(stack?.querySelector(".ui-srn__tile-meta")?.getAttribute("data-nope")).toBe("true");
  });

  it("renders brand marks and stat glyphs as direct svg children", () => {
    const mounted = render(ScheduledRuns, {
      props: {
        tasks: [
          {
            id: "metrics",
            title: "Weekly metrics report",
            usage: 40,
            agent: "Claude Code",
            logo: "github",
            at: { day: 0, session: 0 },
            stats: [{ label: "6 sheets", value: "6", glyph: "file" }],
          },
        ],
        agents: [{ name: "Claude Code", logo: "claude" }],
        now: { day: 0, session: 0 },
      },
    });
    const container = mounted.container;
    const mark = container.querySelector(".ui-srn__mark > svg");
    expect(mark?.getAttribute("viewBox")).toBe("0 0 24 24");
    expect(mark?.querySelector("path")).not.toBeNull();
    const logo = container.querySelector(".ui-srn__agent-logo > svg");
    expect(logo?.querySelector("path")).not.toBeNull();
    const glyph = container.querySelector(".ui-srn__stat > svg");
    expect(glyph?.getAttribute("viewBox")).toBe("0 0 16 16");
    expect(glyph?.querySelector("path")?.getAttribute("d")).toBe("M4 2.5h5l3 3v8H4z");
  });

  it("reports the schedule when Auto finishes", async () => {
    const onScheduled = vi.fn();
    render(ScheduledRuns, {
      props: {
        tasks: [{ id: "oauth", title: "Migrate auth", usage: 40 }],
        autoRun: 5,
        onScheduled,
      },
    });
    await waitFor(() => expect(onScheduled).toHaveBeenCalled());
    expect(onScheduled.mock.calls[0]?.[0]).toHaveLength(1);
    expect(onScheduled.mock.calls[0]?.[0][0].task.id).toBe("oauth");
  });
});
