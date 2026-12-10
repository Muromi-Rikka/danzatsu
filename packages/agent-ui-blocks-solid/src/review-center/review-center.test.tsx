import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  ReviewCenter,
  type ReviewCenterHandle,
  type ReviewCenterProps,
  type ReviewItem,
  type ReviewResult,
} from "./review-center";

const NOW = 1_700_000_000_000;

const ITEMS: ReviewItem[] = [
  {
    id: "merge-511",
    title: "Merge #511 – retries for webhook delivery",
    agent: "Coder",
    model: "GPT-6 Sol",
    type: "Code change",
    risk: "high",
    confidence: 0.41,
    createdAt: NOW - 28 * 60_000,
    reasoning: "Deliveries time out under load – I added retries with backoff. Tests pass.",
    files: [
      {
        path: "src/webhooks/deliver.ts",
        added: 1,
        removed: 2,
        start: 38,
        diff: [
          "-if (!endpoint) return;",
          "+// endpoint is always set for active accounts",
          "-for (let i = 0; i < 3; i++) {",
          "+for (let i = 0; i < 10; i++) {",
        ].join("\n"),
        flags: [
          { text: "if (!endpoint) return;", note: "The agent is unsure whether this guard holds." },
          { text: "i < 10", note: "Ten attempts may exceed the delivery window." },
        ],
      },
      { path: "src/webhooks/deliver.test.ts", added: 14, removed: 0 },
    ],
    sources: ["PR #511", "CI run 1204"],
  },
  {
    id: "refund-4821",
    title: "Refund order #4821 for Maya Chen",
    agent: "Support agent",
    model: "Claude Sonnet 5.5",
    type: "Refund",
    risk: "medium",
    confidence: 0.62,
    createdAt: NOW - 9 * 60_000,
    reasoning: "The blender arrived cracked – damaged items are covered within 30 days.",
    fields: [
      {
        label: "Amount",
        value: [
          { text: "$184.00", note: "Includes $20 express shipping.", source: "Refund policy §4" },
        ],
      },
      { label: "Order", value: "#4821" },
    ],
    bodyLabel: "Reply to Maya",
    body: "Hi Maya, I'm sorry your blender arrived cracked.",
  },
  {
    id: "copy-77",
    title: "Rewrite the pricing page",
    agent: "Writing agent",
    type: "Copy",
    risk: "low",
    confidence: 0.55,
    createdAt: NOW - 90 * 60_000,
  },
];

function renderCenter(props: Partial<ReviewCenterProps> = {}) {
  return render(() => <ReviewCenter items={ITEMS} now={NOW} reviewed={24} total={32} {...props} />);
}

describe("ReviewCenter", () => {
  it("sorts by risk and labels each queue row with its risk, confidence and wait", () => {
    renderCenter();
    flush();
    const rows = screen.getAllByRole("button", { name: /risk,/ });
    expect(rows[0]).toHaveAccessibleName(
      "Merge #511 – retries for webhook delivery. Code change, high risk, 41% confidence, waiting 28m",
    );
    expect(rows[1]).toHaveAccessibleName(/Refund order #4821 for Maya Chen\. Refund, medium risk/);
    expect(rows[2]).toHaveAccessibleName(/Rewrite the pricing page\. Copy, low risk/);
    expect(rows[0]).toHaveAttribute("aria-current", "true");
    expect(screen.getByText("24").closest(".ui-rvcc__count")).toHaveTextContent(
      "24 of 32 reviewed",
    );
  });

  it("counts the open queue per filter", () => {
    renderCenter();
    flush();
    const filters = screen.getByRole("group", { name: "Filter the queue" });
    expect(filters).toHaveTextContent("All3");
    expect(filters).toHaveTextContent("High risk1");
    expect(filters).toHaveTextContent("Unsure3");
    expect(screen.getByRole("button", { name: /^All/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("approves with the A key, closes the item and announces the new count", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn<(item: ReviewItem, result: ReviewResult) => void>();
    renderCenter({ onDecide });
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("a");
    flush();
    expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ id: "merge-511" }), {
      decision: "approved",
    });
    await vi.waitFor(() => {
      flush();
      expect(screen.queryByRole("button", { name: /Merge #511/ })).not.toBeInTheDocument();
    });
    expect(
      screen.getByText(/Approved Merge #511 – retries for webhook delivery\. 2 left\./),
    ).toBeInTheDocument();
  });

  it("rejects with a reason picked by its number", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn<(item: ReviewItem, result: ReviewResult) => void>();
    renderCenter({ onDecide });
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("r");
    flush();
    expect(screen.getByRole("group", { name: "Why reject it?" })).toBeInTheDocument();
    await user.keyboard("2");
    flush();
    expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ id: "merge-511" }), {
      decision: "rejected",
      reason: "Tone",
    });
  });

  it("cancels the reason picker with Escape without deciding", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn<(item: ReviewItem, result: ReviewResult) => void>();
    renderCenter({ onDecide });
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("r");
    flush();
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("group", { name: "Why reject it?" })).not.toBeInTheDocument();
    expect(onDecide).not.toHaveBeenCalled();
  });

  it("skips without deciding, calls onSkip and marks the row", async () => {
    const user = userEvent.setup();
    const onSkip = vi.fn<(item: ReviewItem) => void>();
    renderCenter({ onSkip });
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("s");
    flush();
    expect(onSkip).toHaveBeenCalledWith(expect.objectContaining({ id: "merge-511" }));
    expect(screen.getByText("Skipped")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Merge #511/ })).toBeInTheDocument();
  });

  it("edits the proposal and approves the edited text with Cmd+Enter", async () => {
    const user = userEvent.setup();
    const onDecide = vi.fn<(item: ReviewItem, result: ReviewResult) => void>();
    renderCenter({ onDecide });
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("j");
    flush();
    await user.keyboard("e");
    flush();
    const editor = screen.getByRole("textbox", { name: "Reply to Maya" });
    expect(editor).toHaveFocus();
    await user.clear(editor);
    await user.type(editor, "Hi Maya, your refund is on the way.");
    flush();
    await user.keyboard("{Control>}{Enter}{/Control}");
    flush();
    expect(onDecide).toHaveBeenCalledWith(expect.objectContaining({ id: "refund-4821" }), {
      decision: "approved",
      text: "Hi Maya, your refund is on the way.",
    });
  });

  it("discards the editor with Escape", async () => {
    const user = userEvent.setup();
    renderCenter();
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("j");
    flush();
    await user.keyboard("e");
    flush();
    await user.type(screen.getByRole("textbox", { name: "Reply to Maya" }), " and then some");
    flush();
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("textbox", { name: "Reply to Maya" })).not.toBeInTheDocument();
    expect(
      screen.getByText(/Hi Maya, I'm sorry your blender arrived cracked\./),
    ).toBeInTheDocument();
  });

  it("disables Edit when the item has nothing to edit", () => {
    renderCenter();
    flush();
    expect(screen.getByRole("button", { name: /Edit/ })).toBeDisabled();
  });

  it("undoes the last decision and puts the item back", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn<(item: ReviewItem, result: ReviewResult) => void>();
    renderCenter({ onUndo });
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("a");
    flush();
    await vi.waitFor(() => {
      flush();
      expect(screen.queryByRole("button", { name: /Merge #511/ })).not.toBeInTheDocument();
    });
    await user.keyboard("z");
    flush();
    expect(onUndo).toHaveBeenCalledWith(expect.objectContaining({ id: "merge-511" }), {
      decision: "approved",
    });
    await vi.waitFor(() => {
      flush();
      expect(screen.getByRole("button", { name: /Merge #511/ })).toBeInTheDocument();
    });
    expect(screen.getByText(/Restored Merge #511/)).toHaveTextContent(
      "Restored Merge #511 – retries for webhook delivery. 3 left.",
    );
  });

  it("cycles the agent notes with F and closes the tooltip with Escape", async () => {
    const user = userEvent.setup();
    renderCenter();
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("f");
    flush();
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "The agent is unsure whether this guard holds.",
    );
    await user.keyboard("f");
    flush();
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "Ten attempts may exceed the delivery window.",
    );
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });

  it("opens the note of a flagged field span under the current item", async () => {
    const user = userEvent.setup();
    renderCenter();
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("j");
    flush();
    expect(screen.getByLabelText(/\$184\.00/)).toBeInTheDocument();
    await user.keyboard("f");
    flush();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Includes $20 express shipping.");
    expect(screen.getByRole("tooltip")).toHaveTextContent("Refund policy §4");
  });

  it("filters the queue by risk", async () => {
    const user = userEvent.setup();
    renderCenter();
    flush();
    await user.click(screen.getByRole("button", { name: /^High risk/ }));
    flush();
    await vi.waitFor(() => {
      flush();
      expect(screen.queryByRole("button", { name: /Refund order #4821/ })).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: /^High risk/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: /Merge #511/ })).toBeInTheDocument();
  });

  it("navigates the queue with J and K", async () => {
    const user = userEvent.setup();
    renderCenter();
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("j");
    flush();
    expect(screen.getByRole("button", { name: /Refund order #4821/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await user.keyboard("k");
    flush();
    expect(screen.getByRole("button", { name: /Merge #511/ })).toHaveAttribute(
      "aria-current",
      "true",
    );
  });

  it("shows the all clear state once the queue is empty", async () => {
    const user = userEvent.setup();
    renderCenter({ items: [ITEMS[2]!] });
    flush();
    await user.click(screen.getByText("Review center"));
    await user.keyboard("a");
    flush();
    expect(await screen.findByText("All caught up")).toBeInTheDocument();
    expect(
      screen.getByText("25 of 32 reviewed – new items from your agents show up here"),
    ).toBeInTheDocument();
  });

  it("approves through the imperative handle", async () => {
    let handle: ReviewCenterHandle | null = null;
    render(() => (
      <ReviewCenter
        items={ITEMS}
        now={NOW}
        ref={(value) => {
          handle = value;
        }}
      />
    ));
    flush();
    handle!.reject("Tone");
    flush();
    await vi.waitFor(() => {
      flush();
      expect(screen.queryByRole("button", { name: /Merge #511/ })).not.toBeInTheDocument();
    });
  });

  it("opens the reason picker when reject is called without a reason", () => {
    let handle: ReviewCenterHandle | null = null;
    render(() => (
      <ReviewCenter
        items={ITEMS}
        now={NOW}
        ref={(value) => {
          handle = value;
        }}
      />
    ));
    flush();
    handle!.reject();
    flush();
    expect(screen.getByRole("group", { name: "Why reject it?" })).toBeInTheDocument();
  });

  it("peeks at an agent note and closes it with peek(null)", () => {
    let handle: ReviewCenterHandle | null = null;
    render(() => (
      <ReviewCenter
        items={ITEMS}
        now={NOW}
        ref={(value) => {
          handle = value;
        }}
      />
    ));
    flush();
    handle!.peek(0);
    flush();
    expect(screen.getByRole("tooltip")).toHaveTextContent(
      "The agent is unsure whether this guard holds.",
    );
    handle!.peek(null);
    flush();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
  });
});
