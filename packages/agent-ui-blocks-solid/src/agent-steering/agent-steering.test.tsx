import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { AgentSteering, type SteerNote, type SteerStep } from "./agent-steering";
import { renderWithProps } from "../test-utils";

const steps: SteerStep[] = [
  { id: "s1", title: "Audit callsites", status: "done", duration: 4200 },
  { id: "s2", title: "Refactor handler", status: "active", startedAt: 0 },
  { id: "s3", title: "Run the suite", status: "pending" },
];
const queue: SteerNote[] = [
  { id: "n1", text: "Prefer the shared client" },
  { id: "n2", text: "Skip the legacy path" },
];

function field() {
  return screen.getByRole("textbox", { name: "Steer the agent" });
}

describe("AgentSteering", () => {
  it("marks the active step and counts from the done steps", () => {
    const { container } = render(() => (
      <AgentSteering title="Migrate" agent="Opus" steps={steps} />
    ));
    flush();

    expect(screen.getByRole("list", { name: "Plan" })).toBeInTheDocument();
    expect(screen.getByText("Step 2 of 3")).toBeInTheDocument();
    expect(container.querySelector('.ui-stc__step[data-status="active"]')).toHaveAttribute(
      "aria-current",
      "step",
    );
    expect(container.querySelector(".ui-stc__step-icon")?.getAttribute("data-status")).toBe("done");
    expect(screen.getByText("4.2s")).toBeInTheDocument();
  });

  it("queues a note on Enter and clears the field", async () => {
    const user = userEvent.setup();
    const onQueue = vi.fn();
    render(() => <AgentSteering steps={steps} onQueue={onQueue} />);
    flush();

    await user.type(field(), "Move on to tests{Enter}");
    flush();

    expect(onQueue).toHaveBeenCalledWith("Move on to tests");
    expect(field()).toHaveValue("");
    expect(screen.getByText("Queued for the next step: Move on to tests")).toBeInTheDocument();
  });

  it("interrupts with Ctrl+Enter", async () => {
    const user = userEvent.setup();
    const onInterrupt = vi.fn();
    render(() => <AgentSteering steps={steps} onInterrupt={onInterrupt} />);
    flush();

    await user.type(field(), "Stop now");
    await user.keyboard("{Control>}{Enter}{/Control}");
    flush();
    expect(onInterrupt).toHaveBeenCalledWith("Stop now");
    expect(field()).toHaveValue("");
    expect(screen.getByText("Interrupting: Stop now")).toBeInTheDocument();
  });

  it("keeps a newline on Shift+Enter", async () => {
    const user = userEvent.setup();
    const onQueue = vi.fn();
    render(() => <AgentSteering steps={steps} onQueue={onQueue} />);
    flush();

    await user.type(field(), "Line one{Shift>}{Enter}{/Shift}Line two");
    flush();
    expect(onQueue).not.toHaveBeenCalled();
    expect(field()).toHaveValue("Line one\nLine two");
  });

  it("clears the field on Escape", async () => {
    const user = userEvent.setup();
    render(() => <AgentSteering steps={steps} />);
    flush();

    await user.type(field(), "never mind{Escape}");
    flush();
    expect(field()).toHaveValue("");
  });

  it("sends the draft with the send button and disables it while empty", async () => {
    const user = userEvent.setup();
    const onQueue = vi.fn();
    render(() => <AgentSteering steps={steps} onQueue={onQueue} />);
    flush();

    const send = screen.getByRole("button", { name: "Queue for the next step" });
    expect(send).toBeDisabled();
    await user.type(field(), "Tighten the retry loop");
    flush();
    expect(send).toBeEnabled();
    await user.click(send);
    flush();
    expect(onQueue).toHaveBeenCalledWith("Tighten the retry loop");
  });

  it("promotes and removes queued notes", async () => {
    const user = userEvent.setup();
    const onInterrupt = vi.fn();
    const onRemove = vi.fn();
    const { container } = render(() => (
      <AgentSteering steps={steps} queue={queue} onInterrupt={onInterrupt} onRemove={onRemove} />
    ));
    flush();

    expect(screen.getByText(/Queued for the next step/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove “Skip the legacy path”" }));
    flush();
    expect(onRemove).toHaveBeenCalledWith("n2");

    const [firstNow] = screen.getAllByRole("button", { name: "Now" });
    if (!firstNow) throw new Error("no Now button");
    await user.click(firstNow);
    flush();
    expect(onInterrupt).toHaveBeenCalledWith(queue[0]?.text, "n1");
    // Only picked-up notes are announced; the chip itself stays silent.
    expect(container.querySelector(".ui-stc__sr")).toBeEmptyDOMElement();
  });

  it("keeps tenths on the step span past ten seconds", () => {
    render(() => (
      <AgentSteering
        steps={[{ id: "s1", title: "Long step", status: "done", duration: 12_000 }]}
        status="paused"
      />
    ));
    flush();

    expect(screen.getByText("12.0s")).toBeInTheDocument();
  });

  it("shows only the buttons whose handlers exist", () => {
    const { container } = render(() => <AgentSteering steps={steps} />);
    flush();

    expect(container.querySelector(".ui-stc__icon-btn")).toBeNull();
    expect(screen.queryByRole("button", { name: "Now" })).not.toBeInTheDocument();
  });

  it("shows Resume and a frozen clock while paused", async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    const { container } = render(() => (
      <AgentSteering
        steps={steps.map((step, index) => (index === 1 ? { ...step, startedAt: undefined } : step))}
        status="paused"
        startedAt={Date.now() - 126_000}
        onResume={onResume}
      />
    ));
    flush();

    expect(container.querySelector(".ui-stc")).toHaveAttribute("data-status", "paused");
    expect(screen.getByText("Paused")).toBeInTheDocument();
    expect(container.querySelectorAll(".ui-stc__step-time")[1]).toHaveTextContent("");

    await user.click(screen.getByRole("button", { name: "Resume the run" }));
    expect(onResume).toHaveBeenCalledTimes(1);
  });

  it("closes the field, counts the whole plan and drops the shortcut hints when done", () => {
    const { container } = render(() => (
      <AgentSteering steps={steps} status="done" startedAt={Date.now() - 60_000} />
    ));
    flush();

    expect(field()).toBeDisabled();
    expect(field()).toHaveAttribute("placeholder", "The run has finished");
    expect(screen.getByRole("button", { name: "Queue for the next step" })).toBeDisabled();
    expect(container.querySelector(".ui-stc__compose")).toHaveAttribute("data-disabled");
    expect(screen.getByText("Notes still in the queue were not used")).toBeInTheDocument();
    expect(screen.getByText("3 steps")).toBeInTheDocument();
    expect(screen.getByText(/Done in 1m 00s/)).toBeInTheDocument();
    expect(container.querySelectorAll(".ui-stc__step[data-faded]")).toHaveLength(0);
    expect(screen.queryByRole("button", { name: "Pause the run" })).not.toBeInTheDocument();
  });

  it("fades every step outside the highlight prop", () => {
    const { container } = render(() => <AgentSteering steps={steps} highlight={["s2"]} />);
    flush();

    expect(container.querySelectorAll(".ui-stc__step[data-faded]")).toHaveLength(2);
    expect(screen.getByText("Run the suite").closest(".ui-stc__step")).toHaveAttribute(
      "data-faded",
    );
  });

  it("hides the compose area when compose is false", () => {
    render(() => <AgentSteering steps={steps} compose={false} />);
    flush();

    expect(screen.queryByRole("textbox", { name: "Steer the agent" })).not.toBeInTheDocument();
  });

  it("renders the notes an agent picked up and announces them", async () => {
    const { rerender } = renderWithProps((p) => <AgentSteering {...p()} />, {
      steps,
      agent: "Opus",
    });
    const picked: SteerStep[] = steps.map((step, index) =>
      index === 1
        ? Object.assign({}, step, {
            notes: [
              { id: "n1", text: "Prefer the shared client", picked: "next" },
              { id: "n2", text: "Skip the legacy path", picked: "now" },
            ],
          })
        : step,
    );

    rerender({ steps: picked, agent: "Opus" });

    expect(screen.getByText("Prefer the shared client").closest(".ui-stc__note")).toHaveAttribute(
      "data-picked",
      "next",
    );
    expect(screen.getByText("Picked up")).toBeInTheDocument();
    expect(screen.getByText("Interrupted")).toBeInTheDocument();
    expect(await screen.findByText("Opus picked up: Skip the legacy path")).toBeInTheDocument();
  });

  it("keeps the class override alongside the base class", () => {
    const { container } = render(() => <AgentSteering steps={steps} className="mine" />);
    flush();

    expect(container.querySelector(".ui-stc")?.className).toContain("mine");
  });
});
