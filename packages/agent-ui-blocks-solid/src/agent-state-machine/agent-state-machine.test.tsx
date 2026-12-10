import { flush } from "solid-js";
import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  AgentStateMachine,
  type AgentStateMachineProps,
  type MachineState,
  type MachineTransition,
} from "./agent-state-machine";

const STATES: MachineState[] = [
  {
    id: "plan",
    label: "Planning",
    color: "#8b5cf6",
    tools: [{ name: "Linear", what: "the task" }],
    visits: 3,
    time: 6000,
  },
  {
    id: "tool",
    label: "Calling tool",
    color: "#0ea5e9",
    tools: [{ name: "GitHub", what: "search_code" }],
    visits: 2,
    time: 9000,
  },
  { id: "ask", label: "Waiting for you", kind: "waiting", col: 1, row: 1 },
  { id: "done", label: "Done", kind: "final", col: 2 },
];

const TRANSITIONS: MachineTransition[] = [
  { from: "plan", to: "tool", label: "needs data", count: 2 },
  { from: "tool", to: "tool", label: "timeout, retry", count: 1 },
  { from: "tool", to: "plan", label: "not enough", count: 1 },
  { from: "plan", to: "ask", label: "needs approval" },
  { from: "ask", to: "tool", label: "approved" },
  { from: "tool", to: "done", label: "answered" },
];

const machine = (extra: Partial<AgentStateMachineProps> = {}) =>
  render(() => (
    <AgentStateMachine
      states={STATES}
      transitions={TRANSITIONS}
      current="tool"
      agent={{ name: "Atlas", model: "Opus 5.5" }}
      {...extra}
    />
  ));

describe("AgentStateMachine", () => {
  it("names every state with its visits and time", () => {
    machine();
    flush();
    expect(screen.getByRole("region", { name: "Atlas – states" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Planning, entered 3 times, 6s" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Calling tool – current state, entered 2 times, 9s" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Done, not reached yet" })).toBeInTheDocument();
  });

  it("labels every count with its trigger and how often it fired", () => {
    machine();
    flush();
    expect(
      screen.getByRole("button", { name: "needs data: Planning to Calling tool, 2 times" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "timeout, retry: Calling tool to Calling tool, 1 time" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "needs approval: Planning to Waiting for you, never" }),
    ).toBeInTheDocument();
    expect(screen.getAllByText("0×").length).toBeGreaterThan(0);
  });

  it("announces where the agent is now", () => {
    machine();
    flush();
    expect(screen.getByRole("status")).toHaveTextContent("Running · Calling tool");
  });

  it("says Done when the run ends in a final state", () => {
    machine({ current: "done" });
    flush();
    expect(screen.getByRole("status")).toHaveTextContent("Done");
    expect(screen.getByRole("status")).not.toHaveTextContent("·");
  });

  it("opens a state card with its timing and where it leads", async () => {
    const user = userEvent.setup();
    machine();
    flush();
    await user.click(screen.getByRole("button", { name: /^Calling tool – current state/ }));
    flush();
    const card = document.querySelector(".ui-asmc__card");
    expect(card?.getAttribute("role")).toBe("dialog");
    expect(card?.getAttribute("aria-label")).toBe("Calling tool");
    expect(card).toHaveTextContent("9s");
    expect(card).toHaveTextContent("timeout, retry");
  });

  it("places the card beside its trigger", async () => {
    const user = userEvent.setup();
    machine();
    flush();
    await user.click(screen.getByRole("button", { name: /^Planning, entered/ }));
    flush();
    const card = document.querySelector<HTMLElement>(".ui-asmc__card");
    await waitFor(() => expect(card?.dataset.side).toBe("below"));
    expect(card?.style.left).not.toBe("");
    expect(card?.style.top).not.toBe("");
  });

  it("closes a card with Escape and gives focus back", async () => {
    const user = userEvent.setup();
    machine();
    flush();
    const trigger = screen.getByRole("button", { name: /^Planning, entered/ });
    await user.click(trigger);
    flush();
    expect(document.querySelector(".ui-asmc__card")?.getAttribute("aria-label")).toBe("Planning");
    await user.keyboard("{Escape}");
    flush();
    expect(document.querySelector(".ui-asmc__card")).toBeNull();
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("approves and rejects the waiting state the agent sits in", async () => {
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const user = userEvent.setup();
    machine({ current: "ask", onApprove, onReject });
    flush();
    const trigger = screen.getByRole("button", { name: /^Waiting for you – current state/ });
    await user.click(trigger);
    flush();
    await user.click(screen.getByRole("button", { name: "Approve", hidden: true }));
    flush();
    expect(onApprove).toHaveBeenCalledWith(expect.objectContaining({ id: "ask" }));
    expect(document.querySelector(".ui-asmc__card")).toBeNull();
    await user.click(trigger);
    flush();
    await user.click(screen.getByRole("button", { name: "Reject", hidden: true }));
    flush();
    expect(onReject).toHaveBeenCalledWith(expect.objectContaining({ id: "ask" }));
    expect(document.querySelector(".ui-asmc__card")).toBeNull();
  });

  it("shows a card for a transition and reports the selection", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    machine({ onSelect });
    flush();
    await user.click(
      screen.getByRole("button", { name: "needs approval: Planning to Waiting for you, never" }),
    );
    flush();
    const card = document.querySelector(".ui-asmc__card");
    expect(card?.getAttribute("aria-label")).toBe("needs approval");
    expect(card).toHaveTextContent("Waiting for you");
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ transition: expect.objectContaining({ label: "needs approval" }) }),
    );
  });
});
