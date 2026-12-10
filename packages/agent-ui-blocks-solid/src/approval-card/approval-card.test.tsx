import { flush } from "solid-js";
import { fireEvent, render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApprovalCard, type ApprovalCardProps } from "./approval-card";
import { renderWithProps } from "../test-utils";

const details = [
  { label: "To", value: "Customers – EU (42)" },
  { label: "Subject", value: "What's new in October" },
];

function pending(overrides: Partial<ApprovalCardProps> = {}) {
  return (
    <ApprovalCard
      title="Send campaign email"
      description="October product update · Newsletter"
      risk="medium"
      details={details}
      label="Step 4 · gmail.send"
      {...overrides}
    />
  );
}

function pendingProps(overrides: Partial<ApprovalCardProps> = {}): ApprovalCardProps {
  return {
    title: "Send campaign email",
    description: "October product update · Newsletter",
    risk: "medium",
    details,
    label: "Step 4 · gmail.send",
    ...overrides,
  };
}

describe("ApprovalCard", () => {
  it("renders the request with details, risk and label", () => {
    render(() => pending());
    flush();

    const group = screen.getByRole("group", { name: "Send campaign email" });
    expect(group).toHaveAttribute("data-status", "pending");
    expect(group).toHaveAttribute("data-label");
    expect(screen.getByText("October product update · Newsletter")).toBeVisible();
    expect(screen.getByText("Customers – EU (42)")).toBeVisible();
    expect(screen.getByText("Step 4 · gmail.send")).toBeVisible();
    expect(document.querySelector(".ui-apc__risk")?.textContent).toBe("Medium risk");
    expect(screen.getByRole("button", { name: /approve/i })).toHaveAttribute(
      "aria-keyshortcuts",
      "Meta+Enter Control+Enter",
    );
    expect(screen.getByRole("button", { name: /deny/i })).toHaveAttribute(
      "aria-keyshortcuts",
      "Escape",
    );
    expect(screen.getByRole("checkbox", { name: "Always allow this action" })).not.toBeChecked();
  });

  it("approves with the always flag and moves to the resolved row", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    render(() => pending({ onApprove }));
    flush();

    await user.click(screen.getByRole("checkbox", { name: "Always allow this action" }));
    flush();
    await user.click(screen.getByRole("button", { name: /approve/i }));
    flush();

    expect(onApprove).toHaveBeenCalledWith({ always: true });
    expect(screen.getByRole("group", { name: "Send campaign email" })).toHaveAttribute(
      "data-status",
      "approved",
    );
    const row = screen.getByLabelText("Approved: Send campaign email");
    expect(row).toHaveAttribute("data-status", "approved");
    expect(row.querySelector(".ui-apc__mark")).not.toBeNull();
    expect(document.querySelector(".ui-apc__pending")).toHaveAttribute("data-leaving");
    await vi.waitFor(() =>
      expect(screen.queryByRole("button", { name: /approve/i })).not.toBeInTheDocument(),
    );
  });

  it("moves focus to the resolved row after a decision", async () => {
    const user = userEvent.setup();
    render(() => pending());
    flush();

    await user.click(screen.getByRole("button", { name: /approve/i }));

    const row = screen.getByLabelText("Approved: Send campaign email");
    await vi.waitFor(() => expect(row).toHaveFocus());
  });

  it("locks the card while the approval promise runs and keeps it pending on rejection", async () => {
    const user = userEvent.setup();
    const gate = Promise.withResolvers<void>();
    const onApprove = vi.fn(() => gate.promise);
    render(() => pending({ onApprove }));
    flush();

    await user.click(screen.getByRole("button", { name: /approve/i }));
    flush();

    const group = screen.getByRole("group", { name: "Send campaign email" });
    expect(group).toHaveAttribute("aria-busy", "true");
    expect(group).toHaveAttribute("data-busy");
    expect(screen.getByRole("button", { name: /approve/i })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(group.querySelector(".ui-apc__spinner")).not.toBeNull();

    gate.reject(new Error("nope"));

    await vi.waitFor(() => {
      expect(screen.getByRole("group", { name: "Send campaign email" })).not.toHaveAttribute(
        "aria-busy",
      );
    });
    expect(screen.getByRole("group", { name: "Send campaign email" })).toHaveAttribute(
      "data-status",
      "pending",
    );
  });

  it("stays locked until the approval promise resolves, then flips to approved", async () => {
    vi.useFakeTimers();
    const onApprove = vi.fn(() => {
      const { promise, resolve } = Promise.withResolvers<void>();
      window.setTimeout(resolve, 700);
      return promise;
    });
    try {
      render(() => pending({ onApprove }));
      flush();

      fireEvent.click(screen.getByRole("button", { name: /approve/i }));
      flush();
      expect(screen.getByRole("group", { name: "Send campaign email" })).toHaveAttribute(
        "aria-busy",
        "true",
      );
      expect(screen.getByRole("button", { name: /approve/i })).toHaveAttribute(
        "aria-disabled",
        "true",
      );

      await vi.advanceTimersByTimeAsync(700);
      await vi.advanceTimersByTimeAsync(0);
      flush();
    } finally {
      vi.useRealTimers();
    }

    expect(screen.getByRole("group", { name: "Send campaign email" })).toHaveAttribute(
      "data-status",
      "approved",
    );
    expect(screen.getByRole("group", { name: "Send campaign email" })).not.toHaveAttribute(
      "aria-busy",
    );
  });

  it("denies with Escape while focus is in the card", async () => {
    const user = userEvent.setup();
    const onDeny = vi.fn();
    render(() => pending({ onDeny }));
    flush();

    await user.click(screen.getByRole("checkbox", { name: "Always allow this action" }));
    flush();
    expect(screen.getByRole("group", { name: "Send campaign email" })).toHaveAttribute(
      "data-status",
      "pending",
    );
    await user.keyboard("{Escape}");
    flush();

    expect(onDeny).toHaveBeenCalledWith({ reason: "user" });
    expect(screen.getByLabelText("Denied: Send campaign email")).toBeVisible();
    expect(screen.getByLabelText("Denied: Send campaign email")).toHaveAttribute(
      "data-status",
      "denied",
    );
  });

  it("approves with the meta shortcut from the checkbox", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    render(() => pending({ onApprove }));
    flush();

    await user.click(screen.getByRole("checkbox", { name: "Always allow this action" }));
    flush();
    await user.keyboard("{Meta>}{Enter}{/Meta}");
    flush();

    expect(onApprove).toHaveBeenCalledWith({ always: true });
  });

  it("tab order runs checkbox, edit, deny, approve", async () => {
    const user = userEvent.setup();
    render(() => pending({ onEdit: () => undefined }));
    flush();

    await user.tab();
    expect(screen.getByRole("checkbox", { name: "Always allow this action" })).toHaveFocus();

    await user.tab();
    expect(screen.getByRole("button", { name: "Edit" })).toHaveFocus();

    await user.tab();
    expect(screen.getByRole("button", { name: /deny/i })).toHaveFocus();

    await user.tab();
    expect(screen.getByRole("button", { name: /approve/i })).toHaveFocus();
  });

  it("expires on its own and denies with the timeout reason", async () => {
    vi.useFakeTimers();
    const onDeny = vi.fn();
    const onExpire = vi.fn();
    render(() => pending({ expiresIn: 3, onDeny, onExpire }));
    flush();

    expect(screen.getByText("Expires in 0:03")).toBeVisible();
    expect(screen.getByText("Expires in 0:03").closest(".ui-apc__expires")).not.toBeNull();

    await vi.advanceTimersByTimeAsync(3100);
    flush();

    expect(onExpire).toHaveBeenCalledTimes(1);
    expect(onDeny).toHaveBeenCalledWith({ reason: "timeout" });
    expect(screen.getByLabelText("Denied: Send campaign email")).toBeVisible();
    vi.useRealTimers();
  });

  it("turns the countdown amber in the last ten seconds", async () => {
    vi.useFakeTimers();
    render(() => pending({ expiresIn: 12 }));
    flush();

    expect(screen.getByText("Expires in 0:12").closest(".ui-apc__expires")).not.toHaveAttribute(
      "data-low",
    );

    await vi.advanceTimersByTimeAsync(2100);
    flush();

    expect(screen.getByText("Expires in 0:10").closest(".ui-apc__expires")).toHaveAttribute(
      "data-low",
    );
    vi.useRealTimers();
  });

  it("pauses the countdown while focus is inside the card", async () => {
    vi.useFakeTimers();
    const onDeny = vi.fn();
    render(() => pending({ expiresIn: 5, onDeny }));
    flush();

    screen.getByRole("button", { name: /approve/i }).focus();
    flush();
    await vi.advanceTimersByTimeAsync(4000);
    flush();
    expect(screen.getByText("Expires in 0:05")).toBeVisible();

    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) throw new Error("nothing focused");
    active.blur();
    flush();
    await vi.advanceTimersByTimeAsync(5100);
    flush();
    expect(onDeny).toHaveBeenCalledWith({ reason: "timeout" });
    vi.useRealTimers();
  });

  it("shows the edit button before deny and reports the callback", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    render(() => pending({ onEdit }));
    flush();

    const edit = screen.getByRole("button", { name: "Edit" });
    expect(edit).toHaveClass("ui-apc__btn--ghost");

    await user.click(edit);
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("keeps the actions inside the card when asked", () => {
    render(() => pending({ actions: "card" }));
    flush();
    expect(screen.getByRole("group", { name: "Send campaign email" })).toHaveAttribute(
      "data-actions",
      "card",
    );
    expect(screen.getByRole("button", { name: /approve/i })).toBeVisible();
    expect(
      screen.getByRole("button", { name: /approve/i }).closest(".ui-apc__card"),
    ).not.toBeNull();
  });

  it("hides the always checkbox and shortcut hints when asked", () => {
    render(() => pending({ allowAlways: false, shortcuts: false }));
    flush();

    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(document.querySelector(".ui-apc__kbd")).toBeNull();
  });

  it("tints the risk badge by level", () => {
    render(() => pending({ risk: "high" }));
    flush();

    const badge = document.querySelector(".ui-apc__risk");
    expect(badge).toHaveAttribute("data-risk", "high");
    expect(badge?.textContent).toBe("High risk");
  });

  it("starts resolved and re-enters pending when the status resets", async () => {
    const user = userEvent.setup();
    const onApprove = vi.fn();
    const result = renderWithProps(
      (props) => <ApprovalCard {...props()} />,
      pendingProps({ defaultStatus: "approved", onApprove }),
    );

    expect(screen.getByLabelText("Approved: Send campaign email")).toBeVisible();
    expect(screen.queryByRole("button", { name: /approve/i })).not.toBeInTheDocument();

    result.rerender(pendingProps({ status: "pending", onApprove }));
    await screen.findByRole("button", { name: /approve/i });
    flush();
    expect(document.querySelector(".ui-apc__pending")).toHaveAttribute("data-entering");

    await user.click(screen.getByRole("button", { name: /approve/i }));
    flush();
    expect(onApprove).toHaveBeenCalledWith({ always: false });
  });

  it("names the countdown for screen readers and drops it once decided", async () => {
    const user = userEvent.setup();
    render(() => pending({ expiresIn: 90 }));
    flush();

    const spoken = document.querySelector(".ui-apc__sr[id$='-countdown']");
    expect(spoken?.textContent?.replace(/\s+/g, " ").trim()).toBe(
      "Expires in 90 seconds unless approved. The timer pauses while the card is hovered or focused.",
    );
    expect(
      screen.getByRole("group", { name: "Send campaign email" }).getAttribute("aria-describedby"),
    ).toContain("countdown");

    await user.click(screen.getByRole("button", { name: /deny/i }));
    flush();
    expect(document.querySelector(".ui-apc__expires")).toBeNull();
  });

  it("defaults the countdown id into the description only while pending", () => {
    render(() => pending());
    flush();

    expect(
      screen.getByRole("group", { name: "Send campaign email" }).getAttribute("aria-describedby"),
    ).not.toContain("countdown");
  });
});
