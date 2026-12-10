import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
import { AgentMonitor } from "./agent-monitor";

const steps = [
  { id: "a", label: "Collected 14 issues", state: "done" as const, took: 1700 },
  { id: "b", label: "Drafting the release notes", state: "running" as const, since: 1000 },
  { id: "c", label: "Build the preview", state: "queued" as const },
];

describe("AgentMonitor", () => {
  it("renders the card with the agent, its step, the bill and the position", () => {
    const mounted = render(AgentMonitor, {
      props: {
        state: "running",
        agent: { name: "Claude Opus 5.5", role: "Release agent" },
        since: 0,
        until: 19_000,
        cost: 0.42,
        steps,
      },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-agmc__card")).toBeTruthy();
    expect(screen.getByText("Claude Opus 5.5")).toBeTruthy();
    expect(screen.getAllByText("Drafting the release notes").length).toBeGreaterThan(0);
    expect(screen.getByText("$0.420")).toBeTruthy();
    expect(screen.getByText("2/3")).toBeTruthy();
    expect(screen.getByRole("img").getAttribute("aria-label")).toBe(
      "Collected 14 issues, 1.7s; Drafting the release notes, 18s",
    );
  });

  it("opens a finished step's info card and returns focus to the row on Escape", async () => {
    const user = userEvent.setup();
    render(AgentMonitor, {
      props: {
        steps: [
          {
            id: "a",
            label: "Collected 14 issues",
            state: "done",
            took: 1700,
            detail: "Via Linear",
          },
        ],
      },
    });
    const row = screen.getByRole("button", { name: /Collected 14 issues/ });
    await user.click(row);
    await nextTick();
    expect(row.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog").getAttribute("aria-label")).toBe("Collected 14 issues");
    await user.keyboard("{Escape}");
    await nextTick();
    expect(row.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(row);
  });

  it("shows when a step started, how long it took, its share of the run and its state", async () => {
    const user = userEvent.setup();
    render(AgentMonitor, {
      props: {
        since: 0,
        until: 10_000,
        steps: [
          { id: "a", label: "Collect", state: "done", since: 0, took: 3000 },
          { id: "b", label: "Draft", state: "done", since: 3000, took: 2000 },
        ],
      },
    });
    await user.click(screen.getByRole("button", { name: /Draft/ }));
    await nextTick();
    const facts = screen.getByRole("dialog").querySelector(".ui-agmc__info-facts");
    expect(facts?.textContent).toBe("Started+0:03Took2.0sShare40%StateDone");
  });

  it("closes the info card from its own close button", async () => {
    const user = userEvent.setup();
    render(AgentMonitor, {
      props: { steps: [{ id: "a", label: "Tests", state: "done", took: 900 }] },
    });
    await user.click(screen.getByRole("button", { name: /Tests/ }));
    await nextTick();
    await user.click(screen.getByRole("button", { name: "Close" }));
    await nextTick();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("allows with Enter and declines with Escape while waiting", async () => {
    const onAllow = vi.fn();
    const onDecline = vi.fn();
    const user = userEvent.setup();
    const mounted = render(AgentMonitor, {
      props: {
        state: "waiting",
        ask: { title: "Ready to ship", command: "gh release create v3.2.0" },
        onAllow,
        onDecline,
      },
    });
    const container = mounted.container;
    const card = container.querySelector<HTMLElement>(".ui-agmc__card");
    expect(card).toBeTruthy();
    expect(container.querySelector(".ui-agmc__code")?.textContent).toBe("gh release create v3.2.0");
    card?.focus();
    await user.keyboard("{Enter}");
    expect(onAllow).toHaveBeenCalledOnce();
    await user.keyboard("{Escape}");
    expect(onDecline).toHaveBeenCalledOnce();
  });

  it("folds into a bar and moves focus to the fold control when reopened", async () => {
    const user = userEvent.setup();
    render(AgentMonitor, { props: { agent: { name: "Sonnet" }, defaultFolded: true } });
    expect(screen.getByRole("button", { name: /Sonnet: Idle/ })).toBeTruthy();
    await user.click(screen.getByLabelText(/Sonnet: Idle/));
    await nextTick();
    expect(screen.getByRole("button", { name: "Fold away" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Fold away" }));
  });

  it("flags a failed run and offers a retry", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    const mounted = render(AgentMonitor, {
      props: { state: "failed", error: "Deploy refused", onRetry },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-agmc__flag")).toBeTruthy();
    expect(screen.getByText("Deploy refused")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("scrolls the step list with the arrow keys", async () => {
    const many = Array.from({ length: 5 }, (_, index) => ({
      id: `s${index}`,
      label: `Step ${index}`,
      state: "done" as const,
      took: 400,
    }));
    const mounted = render(AgentMonitor, { props: { steps: many } });
    const container = mounted.container;
    const list = container.querySelector<HTMLElement>(".ui-agmc__steps");
    expect(list?.getAttribute("tabindex")).toBe("0");
    const scrollBy = vi.fn();
    if (list) list.scrollBy = scrollBy;
    if (!list) throw new Error("list not found");
    await fireEvent.keyDown(list, { key: "ArrowDown" });
    await fireEvent.keyDown(list, { key: "ArrowUp" });
    expect(scrollBy.mock.calls.map((call) => call[0].top)).toEqual([26, -26]);
  });

  it("points at the segment under the pointer", async () => {
    const mounted = render(AgentMonitor, {
      props: { steps: [{ id: "a", label: "First pass", state: "done", took: 1200 }] },
    });
    const container = mounted.container;
    const seg = container.querySelector<HTMLElement>(".ui-agmc__seg");
    if (!seg) throw new Error("segment not found");
    await fireEvent.mouseEnter(seg);
    await nextTick();
    expect(container.querySelector(".ui-agmc")?.getAttribute("data-pointing")).toBe("");
    expect(seg.getAttribute("data-hot")).toBe("");
    await fireEvent.mouseLeave(seg);
    await nextTick();
    expect(seg.getAttribute("data-hot")).toBeNull();
  });

  it("closes the info card before declining while waiting", async () => {
    const onDecline = vi.fn();
    const user = userEvent.setup();
    const mounted = render(AgentMonitor, {
      props: {
        state: "waiting",
        steps: [{ id: "a", label: "Tests", state: "done", took: 900 }],
        onDecline,
      },
    });
    await user.click(screen.getByRole("button", { name: /Tests/ }));
    await nextTick();
    const card = mounted.container.querySelector<HTMLElement>(".ui-agmc__card");
    card?.focus();
    await user.keyboard("{Escape}");
    await nextTick();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onDecline).not.toHaveBeenCalled();
  });

  it("falls back to No task yet when a running run has no step", async () => {
    render(AgentMonitor, { props: { state: "running" } });
    await nextTick();
    expect(screen.getByText("No task yet")).toBeTruthy();
  });
});
