import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { fireEvent, render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { AgentMonitor } from "./agent-monitor";

const steps = [
  { id: "a", label: "Collected 14 issues", state: "done" as const, took: 1700 },
  { id: "b", label: "Drafting the release notes", state: "running" as const, since: 1000 },
  { id: "c", label: "Build the preview", state: "queued" as const },
];

describe("AgentMonitor", () => {
  it("renders the card with the agent, its step, the bill and the position", () => {
    const { container } = render(() => (
      <AgentMonitor
        state="running"
        agent={{ name: "Claude Opus 5.5", role: "Release agent" }}
        since={0}
        until={19_000}
        cost={0.42}
        steps={steps}
      />
    ));
    flush();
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
    render(() => (
      <AgentMonitor
        steps={[
          {
            id: "a",
            label: "Collected 14 issues",
            state: "done",
            took: 1700,
            detail: "Via Linear",
          },
        ]}
      />
    ));
    flush();
    const row = screen.getByRole("button", { name: /Collected 14 issues/ });
    await user.click(row);
    flush();
    expect(row.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("dialog").getAttribute("aria-label")).toBe("Collected 14 issues");
    await user.keyboard("{Escape}");
    flush();
    expect(row.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(row);
  });

  it("shows when a step started, how long it took, its share of the run and its state", async () => {
    const user = userEvent.setup();
    render(() => (
      <AgentMonitor
        since={0}
        until={10_000}
        steps={[
          { id: "a", label: "Collect", state: "done", since: 0, took: 3000 },
          { id: "b", label: "Draft", state: "done", since: 3000, took: 2000 },
        ]}
      />
    ));
    flush();
    await user.click(screen.getByRole("button", { name: /Draft/ }));
    flush();
    const facts = screen.getByRole("dialog").querySelector(".ui-agmc__info-facts");
    expect(facts?.textContent).toBe("Started+0:03Took2.0sShare40%StateDone");
  });

  it("closes the info card from its own close button", async () => {
    const user = userEvent.setup();
    render(() => <AgentMonitor steps={[{ id: "a", label: "Tests", state: "done", took: 900 }]} />);
    flush();
    await user.click(screen.getByRole("button", { name: /Tests/ }));
    flush();
    await user.click(screen.getByRole("button", { name: "Close" }));
    flush();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("allows with Enter and declines with Escape while waiting", async () => {
    const onAllow = vi.fn();
    const onDecline = vi.fn();
    const user = userEvent.setup();
    const { container } = render(() => (
      <AgentMonitor
        state="waiting"
        ask={{ title: "Ready to ship", command: "gh release create v3.2.0" }}
        onAllow={onAllow}
        onDecline={onDecline}
      />
    ));
    flush();
    const card = container.querySelector<HTMLElement>(".ui-agmc__card");
    expect(card).toBeTruthy();
    expect(container.querySelector(".ui-agmc__code")?.textContent).toBe("gh release create v3.2.0");
    card?.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(onAllow).toHaveBeenCalledOnce();
    await user.keyboard("{Escape}");
    flush();
    expect(onDecline).toHaveBeenCalledOnce();
  });

  it("folds into a bar and moves focus to the fold control when reopened", async () => {
    const user = userEvent.setup();
    render(() => <AgentMonitor agent={{ name: "Sonnet" }} defaultFolded />);
    flush();
    expect(screen.getByRole("button", { name: /Sonnet: Idle/ })).toBeTruthy();
    await user.click(screen.getByLabelText(/Sonnet: Idle/));
    flush();
    expect(screen.getByRole("button", { name: "Fold away" })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Fold away" }));
  });

  it("flags a failed run and offers a retry", async () => {
    const onRetry = vi.fn();
    const user = userEvent.setup();
    const { container } = render(() => (
      <AgentMonitor state="failed" error="Deploy refused" onRetry={onRetry} />
    ));
    flush();
    expect(container.querySelector(".ui-agmc__flag")).toBeTruthy();
    expect(screen.getByText("Deploy refused")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    flush();
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("scrolls the step list with the arrow keys", () => {
    const many = Array.from({ length: 5 }, (_, index) => ({
      id: `s${index}`,
      label: `Step ${index}`,
      state: "done" as const,
      took: 400,
    }));
    const { container } = render(() => <AgentMonitor steps={many} />);
    flush();
    const list = container.querySelector<HTMLElement>(".ui-agmc__steps");
    expect(list?.getAttribute("tabindex")).toBe("0");
    const scrollBy = vi.fn();
    if (list) list.scrollBy = scrollBy;
    if (!list) throw new Error("list not found");
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: "ArrowUp" });
    expect(scrollBy.mock.calls.map((call) => call[0].top)).toEqual([26, -26]);
  });

  it("points at the segment under the pointer", () => {
    const { container } = render(() => (
      <AgentMonitor steps={[{ id: "a", label: "First pass", state: "done", took: 1200 }]} />
    ));
    flush();
    const seg = container.querySelector<HTMLElement>(".ui-agmc__seg");
    if (!seg) throw new Error("segment not found");
    fireEvent.mouseEnter(seg);
    flush();
    expect(container.querySelector(".ui-agmc")?.getAttribute("data-pointing")).toBe("");
    expect(seg.getAttribute("data-hot")).toBe("");
    fireEvent.mouseLeave(seg);
    flush();
    expect(seg.getAttribute("data-hot")).toBeNull();
  });

  it("closes the info card before declining while waiting", async () => {
    const onDecline = vi.fn();
    const user = userEvent.setup();
    const { container } = render(() => (
      <AgentMonitor
        state="waiting"
        steps={[{ id: "a", label: "Tests", state: "done", took: 900 }]}
        onDecline={onDecline}
      />
    ));
    flush();
    await user.click(screen.getByRole("button", { name: /Tests/ }));
    flush();
    const card = container.querySelector<HTMLElement>(".ui-agmc__card");
    card?.focus();
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(onDecline).not.toHaveBeenCalled();
  });

  it("falls back to No task yet when a running run has no step", () => {
    render(() => <AgentMonitor state="running" />);
    flush();
    expect(screen.getByText("No task yet")).toBeTruthy();
  });
});
