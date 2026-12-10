import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RunControls } from "./run-controls";

const answer = "Three days in Kyoto fits. Day one is the eastern temples walk.";

function idleField() {
  return screen.getByRole("textbox", { name: "Message" });
}

function runningField() {
  return screen.getByRole("textbox", { name: "Steer or queue a message" });
}

describe("RunControls", () => {
  it("sends with Enter when idle and clears the field", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<RunControls onSend={onSend} />);

    await user.type(idleField(), "Plan a trip{Enter}");

    expect(onSend).toHaveBeenCalledWith("Plan a trip");
    expect(idleField()).toHaveValue("");
  });

  it("keeps a new line on Shift+Enter instead of sending", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    render(<RunControls onSend={onSend} />);

    await user.type(idleField(), "Plan a trip{Shift>}{Enter}{/Shift}then a list");

    expect(onSend).not.toHaveBeenCalled();
    expect(idleField()).toHaveValue("Plan a trip\nthen a list");
  });

  it("steers with Enter and queues with Alt+Enter while running", async () => {
    const user = userEvent.setup();
    const onSteer = vi.fn();
    const onQueue = vi.fn();
    render(<RunControls status="running" answer={answer} onSteer={onSteer} onQueue={onQueue} />);

    await user.type(runningField(), "Keep it to three days{Enter}");
    await user.type(runningField(), "Add a packing list{Alt>}{Enter}{/Alt}");

    expect(onSteer).toHaveBeenCalledWith("Keep it to three days");
    expect(onQueue).toHaveBeenCalledWith("Add a packing list");
  });

  it("offers Queue and Steer once there is text while running", async () => {
    const user = userEvent.setup();
    const onSteer = vi.fn();
    const onQueue = vi.fn();
    render(<RunControls status="running" answer={answer} onSteer={onSteer} onQueue={onQueue} />);

    expect(screen.queryByRole("button", { name: "Steer" })).not.toBeInTheDocument();
    await user.type(runningField(), "Slow down");

    await user.click(screen.getByRole("button", { name: "Queue" }));
    expect(onQueue).toHaveBeenCalledWith("Slow down");

    await user.type(runningField(), "Go left");
    await user.click(screen.getByRole("button", { name: "Steer" }));
    expect(onSteer).toHaveBeenCalledWith("Go left");
  });

  it("stops on Escape and on the Stop button", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    render(<RunControls status="running" answer={answer} onStop={onStop} />);

    await user.click(runningField());
    await user.keyboard("{Escape}");
    await user.click(screen.getByRole("button", { name: "Stop the run (Esc)" }));

    expect(onStop).toHaveBeenCalledTimes(2);
  });

  it("switches Chat and Act by click and by arrow key", async () => {
    const user = userEvent.setup();
    const onModeChange = vi.fn();
    render(<RunControls onModeChange={onModeChange} />);

    await user.click(screen.getByRole("radio", { name: "Chat" }));
    expect(onModeChange).toHaveBeenLastCalledWith("chat");
    expect(screen.getByRole("radio", { name: "Chat" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "Chat" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("radio", { name: "Act" })).toHaveAttribute("tabindex", "-1");

    screen.getByRole("radio", { name: "Chat" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(onModeChange).toHaveBeenLastCalledWith("act");
    expect(screen.getByRole("radio", { name: "Act" })).toHaveFocus();
  });

  it("picks a permission from the menu", async () => {
    const user = userEvent.setup();
    const onPermissionChange = vi.fn();
    render(<RunControls onPermissionChange={onPermissionChange} />);

    const trigger = screen.getByRole("button", { name: "Permissions: Ask first" });
    await user.click(trigger);

    expect(screen.getByRole("menu", { hidden: true })).toHaveAttribute(
      "aria-label",
      "What the agent may do",
    );
    const ask = screen.getByRole("menuitemradio", { name: /Ask first/, hidden: true });
    const full = screen.getByRole("menuitemradio", { name: /Full access/, hidden: true });

    expect(ask).toHaveAttribute("aria-checked", "true");

    await user.click(full);
    expect(onPermissionChange).toHaveBeenCalledWith("full");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(trigger).toHaveFocus();
  });

  it("closes the permission menu on Escape before stopping the run", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    render(<RunControls status="running" answer={answer} onStop={onStop} />);

    const trigger = screen.getByRole("button", { name: "Permissions: Ask first" });
    await user.click(trigger);
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());
    expect(onStop).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("disables permissions in Chat mode and shows Full access in red", async () => {
    const user = userEvent.setup();
    render(<RunControls defaultPermission="full" />);

    expect(screen.getByRole("button", { name: "Permissions: Full access" })).toHaveAttribute(
      "data-tone",
      "alert",
    );

    await user.click(screen.getByRole("radio", { name: "Chat" }));
    expect(screen.getByRole("button", { name: "Permissions: Full access" })).toBeDisabled();
  });

  it("removes a queued message and counts the rest", async () => {
    const user = userEvent.setup();
    const onUnqueue = vi.fn();
    render(
      <RunControls
        status="running"
        answer={answer}
        queue={[
          { id: "q1", text: "Add a packing list" },
          { id: "q2", text: "Book a table" },
        ]}
        onUnqueue={onUnqueue}
      />,
    );

    const list = screen.getByRole("list", { name: "Queued messages" });
    expect(list.querySelectorAll(".ui-rclc__queued")).toHaveLength(2);
    expect(list).toHaveTextContent("Next");
    expect(list).toHaveTextContent("#2");
    expect(list).not.toHaveAttribute("data-more");

    await user.click(
      screen.getByRole("button", { name: "Remove “Add a packing list” from the queue" }),
    );
    expect(onUnqueue).toHaveBeenCalledWith("q1");
  });

  it("marks a queue longer than four as scrollable", () => {
    render(
      <RunControls
        status="running"
        answer={answer}
        queue={Array.from({ length: 5 }, (_, index) => ({
          id: `q${index}`,
          text: `Message ${index}`,
        }))}
      />,
    );

    expect(screen.getByRole("list", { name: "Queued messages" })).toHaveAttribute("data-more");
  });

  it("shows the stop point, the actions and the word count after a stop", async () => {
    const user = userEvent.setup();
    const onResume = vi.fn();
    const onRetry = vi.fn();
    const onDismiss = vi.fn();
    const { container } = render(
      <RunControls
        prompt="Plan a trip"
        status="stopped"
        answer={answer}
        onResume={onResume}
        onRetry={onRetry}
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByText("Stopped at 12 words")).toBeInTheDocument();
    expect(container.querySelector(".ui-rclc__cut")).not.toBeNull();
    expect(container.querySelector(".ui-rclc__state")).toHaveTextContent("Stopped");
    expect(container.querySelector(".ui-rclc__act[data-main]")).toHaveTextContent("Resume");

    await user.click(screen.getByRole("button", { name: "Resume" }));
    await user.click(screen.getByRole("button", { name: "Retry" }));
    await user.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(onResume).toHaveBeenCalledTimes(1);
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it("marks an error in red and offers Resume as the main action", () => {
    const { container } = render(
      <RunControls prompt="Plan a trip" status="error" answer={answer} />,
    );

    expect(container.querySelector(".ui-rclc__state")).toHaveAttribute("data-tone", "alert");
    expect(container.querySelector(".ui-rclc__cut")).toHaveAttribute("data-tone", "alert");
    expect(container.querySelector(".ui-rclc__act[data-main]")).toHaveTextContent("Resume");
    expect(screen.getByRole("status")).toHaveTextContent("Agent: Connection lost");
    expect(screen.getByText("Stopped mid-answer")).toBeInTheDocument();
  });

  it("shows the time it took when done, and the caret while writing", () => {
    const { container, rerender } = render(
      <RunControls
        agent={{ id: "travel", name: "Trip planner" }}
        prompt="Plan a trip"
        status="done"
        answer={answer}
        took={14}
      />,
    );

    expect(screen.getByText("Done in 0:14")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Trip planner: Done");
    expect(container.querySelector(".ui-rclc__act")).toHaveTextContent("Retry");

    rerender(<RunControls prompt="Plan a trip" status="running" answer={answer} />);
    expect(container.querySelector(".ui-rclc__caret")).not.toBeNull();
    expect(container.querySelector(".ui-rclc__mark")).toHaveAttribute("data-busy");
    expect(screen.getByRole("status")).toHaveTextContent("Agent: Writing");
  });

  it("paints the waiting dots, the empty start and the step", () => {
    const { container, rerender } = render(
      <RunControls
        agent={{ id: "travel", name: "Trip planner" }}
        prompt="Plan Lisbon"
        status="running"
      />,
    );

    expect(container.querySelector(".ui-rclc__dots")).not.toBeNull();
    expect(container.querySelector(".ui-rclc__answer")).toHaveAttribute("data-empty");
    expect(screen.getByRole("status")).toHaveTextContent("Trip planner: Thinking");

    rerender(<RunControls />);
    expect(container.querySelector(".ui-rclc__empty")).not.toBeNull();
    expect(screen.getByRole("status").textContent).toBe("");
  });

  it("draws a steering note into the answer where it landed", () => {
    const { container } = render(
      <RunControls
        prompt="Plan a trip"
        status="running"
        answer="Three days in Kyoto fits."
        steers={[{ at: 6, text: "Keep it to three days" }]}
      />,
    );

    const notes = container.querySelectorAll(".ui-rclc__steer");
    expect(notes).toHaveLength(1);
    expect(notes[0]).toHaveTextContent("Keep it to three days");
    expect(container.querySelector(".ui-rclc__state")).toHaveTextContent("Writing · steered");
  });

  it("warns once the context is 80 percent full and marks the field keys", () => {
    const { container } = render(<RunControls context={0.86} />);

    const ctx = container.querySelector(".ui-rclc__ctx");
    expect(ctx).toHaveAttribute("data-high");
    expect(ctx).toHaveAttribute("title", "86% of the context window in use");

    const described = idleField().getAttribute("aria-describedby");
    expect(document.getElementById(described ?? "")).toHaveTextContent(
      "Enter sends, Shift Enter adds a line",
    );
  });
});
