import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApprovalGates, type ApprovalGate, type ApprovalGatesProps } from "./approval-gates";
import { renderWithProps } from "../test-utils";

const gates: ApprovalGate[] = [
  {
    id: "migrate",
    agent: "Coder",
    kind: "tool",
    action: "Run the database migration",
    reason: "Writes to the production database",
    status: "approved",
    at: "6m ago",
    input: '{ "migration": "2026_11_05_add_seat_prices" }',
  },
  {
    id: "prices",
    agent: "Coder",
    logo: "claude",
    kind: "file",
    action: "Change prices in pricing.ts",
    reason: "Changes what customers pay from Monday",
    status: "open",
    at: "1m ago",
    diff: [
      {
        file: "src/billing/pricing.ts",
        lines: [
          { type: "same", text: "export const plans = {" },
          { type: "del", text: 'pro: { seat: 8, currency: "usd" },' },
          { type: "add", text: 'pro: { seat: 10, currency: "usd" },' },
        ],
      },
    ],
    context: ["Migration approved", "Checkout tests passed"],
    files: ["src/billing/pricing.ts"],
    holds: ["Deploy to production", "Post to #launch"],
  },
  {
    id: "email",
    agent: "Writer",
    kind: "message",
    action: "Email 1,284 trial users",
    reason: "Goes out to customers",
    status: "open",
    input: "Subject: What's new\n\nHi there…",
  },
  {
    id: "deploy",
    agent: "Deployer",
    kind: "tool",
    action: "Deploy to production",
    reason: "Irreversible",
    status: "edited",
    at: "2m ago",
  },
];

function props(overrides: Partial<ApprovalGatesProps> = {}): ApprovalGatesProps {
  return { gates, ...overrides };
}

describe("ApprovalGates", () => {
  it("puts the first open request on top with its diff, holds and the decided list", () => {
    const { container } = render(() => (
      <ApprovalGates gates={gates} task="Launch the new pricing page" live />
    ));
    flush();

    expect(container.querySelector(".ui-gatec")).toHaveAttribute("data-state", "waiting");
    expect(screen.getByText("Launch the new pricing page")).toBeVisible();
    expect(screen.getByText("Waiting on you", { selector: ".ui-gatec__pill" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Change prices in pricing.ts" })).toBeVisible();
    expect(screen.getByText("Changes what customers pay from Monday")).toBeVisible();
    expect(screen.getByText(/Deploy to production/, { selector: ".ui-gatec__held" })).toBeVisible();
    expect(container.querySelectorAll(".ui-gatec__dl[data-type='ctx']")).toHaveLength(1);
    expect(container.querySelectorAll(".ui-gatec__dl[data-type='add']")).toHaveLength(1);
    expect(container.querySelectorAll(".ui-gatec__dl[data-type='del']")).toHaveLength(1);
    expect(screen.getByText("Added:")).toBeInTheDocument();
    expect(screen.getByText("Removed:")).toBeInTheDocument();

    expect(screen.getByRole("group", { name: "2 requests waiting – 1 of 2" })).toBeVisible();
    expect(screen.getByText("1 of 2")).toBeInTheDocument();

    const decided = screen.getByRole("button", { name: /Run the database migration/ });
    expect(decided).toHaveTextContent("Approved");
    expect(screen.getByRole("button", { name: /Deploy to production/ })).toHaveTextContent(
      "Approved with changes",
    );
    expect(container.querySelector(".ui-gatec__row-tag")).toBeNull();
  });

  it("approves the top request, announces it, promotes the next and focuses Approve", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    render(() => <ApprovalGates gates={gates} onDecide={onDecide} />);
    flush();

    await user.click(screen.getByRole("button", { name: "Approve" }));
    flush();

    expect(onDecide).toHaveBeenCalledWith("prices", "approved", undefined);
    expect(screen.getByRole("heading", { name: "Email 1,284 trial users" })).toBeVisible();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Approved: Change prices in pricing.ts. 1 request left",
    );
    expect(screen.getByRole("button", { name: "Approve" })).toHaveFocus();
  });

  it("edits with ⌘↵ and leaves editing with Esc back to Ask for changes", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    render(() => <ApprovalGates gates={gates} onDecide={onDecide} />);
    flush();

    await user.click(screen.getByRole("button", { name: "Ask for changes" }));
    flush();
    const field = screen.getByRole("textbox", { name: "What should change" });
    expect(field).toHaveFocus();
    expect(screen.getByText("What should change?", { selector: ".ui-gatec__label" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Approve with changes" })).toBeDisabled();

    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask for changes" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Ask for changes" }));
    flush();
    await user.type(screen.getByRole("textbox"), "Raise only the pro seat");
    flush();
    expect(screen.getByRole("button", { name: "Approve with changes" })).toBeEnabled();
    await user.keyboard("{Meta>}{Enter}{/Meta}");
    flush();

    expect(onDecide).toHaveBeenCalledWith("prices", "edited", "Raise only the pro seat");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Approved with changes: Change prices in pricing.ts. 1 request left",
    );
  });

  it("plays the card out when the parent decides the top request", () => {
    const result = renderWithProps((p) => <ApprovalGates {...p()} />, props());

    result.rerender(
      props({
        gates: gates.map((gate): ApprovalGate =>
          gate.id === "prices" ? { ...gate, status: "approved" } : gate,
        ),
      }),
    );

    const leading = document.querySelector(".ui-gatec__card--leaving");
    expect(leading).toHaveAttribute("data-decision", "approved");
    expect(leading).toHaveTextContent("Change prices in pricing.ts");
    expect(screen.getByRole("heading", { name: "Email 1,284 trial users" })).toBeVisible();
  });

  it("rejects the top request and keeps it as the point where the run stopped", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn();
    render(() => <ApprovalGates gates={gates} onDecide={onDecide} />);
    flush();

    await user.click(screen.getByRole("button", { name: "Reject" }));
    flush();

    expect(onDecide).toHaveBeenCalledWith("prices", "rejected", undefined);
    const decided = screen.getByRole("button", { name: /Change prices in pricing.ts/ });
    expect(decided).toHaveTextContent("Stopped the run");
  });

  it("moves between open requests with the arrows and focuses Approve", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <ApprovalGates gates={gates} />);
    flush();

    screen.getByRole("button", { name: "Approve" }).focus();
    await user.keyboard("{ArrowRight}");
    flush();

    expect(screen.getByRole("heading", { name: "Email 1,284 trial users" })).toBeVisible();
    expect(container.querySelector(".ui-gatec__stack")).toHaveAttribute("data-count", "2");
    expect(screen.getByRole("button", { name: "Approve" })).toHaveFocus();

    await user.keyboard("{ArrowLeft}");
    flush();
    expect(screen.getByRole("heading", { name: "Change prices in pricing.ts" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Approve" })).toHaveFocus();
  });

  it("opens and closes a decided row with Enter and Space", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <ApprovalGates gates={gates} />);
    flush();

    const row = screen.getByRole("button", { name: /Run the database migration/ });
    const fold = container.querySelector("#" + row.getAttribute("aria-controls"));
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(fold).not.toHaveAttribute("data-open");

    row.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(fold).toHaveAttribute("data-open");
    expect(screen.getByText("Writes to the production database")).toBeVisible();

    await user.keyboard(" ");
    flush();
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(fold).not.toHaveAttribute("data-open");
  });

  it("folds the full context open and back", async () => {
    const user = userEvent.setup();
    const { container } = render(() => <ApprovalGates gates={gates} />);
    flush();

    const more = screen.getByRole("button", { name: "Full context" });
    const fold = container.querySelector("#" + more.getAttribute("aria-controls"));
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(fold).not.toHaveAttribute("data-open");
    expect(container.querySelector(".ui-gatec__diff")).not.toHaveAttribute("data-full");

    await user.click(more);
    flush();
    expect(more).toHaveAttribute("aria-expanded", "true");
    expect(fold).toHaveAttribute("data-open");
    expect(screen.getByText("Checkout tests passed")).toBeVisible();
    expect(screen.getByText("Touches")).toBeVisible();
    expect(container.querySelector(".ui-gatec__diff")).toHaveAttribute("data-full");

    await user.click(more);
    flush();
    expect(more).toHaveAttribute("aria-expanded", "false");
    expect(fold).not.toHaveAttribute("data-open");
  });

  it("shows one open request without a pager", () => {
    const { container } = render(() => (
      <ApprovalGates
        gates={[gates[0]!, gates[3]!, { ...gates[2]!, holds: undefined }]}
        task="Launch"
      />
    ));
    flush();

    expect(container.querySelector(".ui-gatec__pager")).toHaveAttribute("data-off");
    expect(screen.getByText("1 of 1")).toBeInTheDocument();
    expect(container.querySelector(".ui-gatec__back")).toBeNull();
  });

  it("reads as running with nothing waiting while the run is live", () => {
    render(() => <ApprovalGates gates={gates.filter((gate) => gate.status !== "open")} live />);
    flush();

    expect(screen.getByText("Running", { selector: ".ui-gatec__pill" })).toBeVisible();
    expect(
      screen.getByText("Nothing waits for you", { selector: ".ui-gatec__empty-title" }),
    ).toBeVisible();
    expect(screen.getByText("New requests show up here as the agents ask")).toBeVisible();
  });

  it("stops the empty card when a request was rejected and the run is over", () => {
    const { container } = render(() => (
      <ApprovalGates gates={[{ ...gates[3]!, status: "rejected" }]} />
    ));
    flush();

    expect(container.querySelector(".ui-gatec")).toHaveAttribute("data-state", "stopped");
    expect(container.querySelector(".ui-gatec__empty-mark")).toHaveAttribute(
      "data-state",
      "stopped",
    );
    expect(
      screen.getByText("The run stopped", { selector: ".ui-gatec__empty-title" }),
    ).toBeVisible();
    expect(screen.getByText(/was rejected – nothing after it runs/)).toBeVisible();
    expect(screen.getByText(/Stopped at “Deploy to production”/)).toBeVisible();
  });
});
