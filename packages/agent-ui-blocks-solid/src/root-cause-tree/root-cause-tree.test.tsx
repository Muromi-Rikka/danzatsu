import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { flush } from "solid-js";
import { describe, expect, it, vi } from "vitest";
import { RootCauseTree, type Cause } from "./root-cause-tree";

const failure: Cause & { detail?: string } = {
  id: "failure",
  title: "Checkout tests failing",
  detail: "4 of 12",
  files: ["tests/checkout.test.ts"],
  children: [
    {
      id: "coupon",
      title: "Coupon ignored",
      gate: "and",
      status: "confirmed",
      files: ["app/checkout/coupon.ts", "app/cart/total.ts"],
      children: [
        {
          id: "percent",
          title: "Sent as amount",
          status: "confirmed",
          result: "The coupon goes out as 20 – Stripe reads that as $20 off, not 20 %.",
          files: ["app/checkout/coupon.ts"],
          evidence: {
            kind: "Diff",
            source: "app/checkout/coupon.ts",
            content: "- amount_off\n+ percent_off",
          },
          at: 42_000,
        },
        {
          id: "recompute",
          title: "Cart drops it",
          status: "ruled-out",
          result: "The cart recomputes its total after the coupon.",
        },
      ],
    },
    {
      id: "stripe",
      title: "Stripe errors",
      status: "ruled-out",
      result: "Every call came back 200.",
      at: 43_000,
    },
    { id: "cache", title: "Cache stale", status: "checking" },
  ],
};

const untouched: Cause & { detail?: string } = {
  id: "failure",
  title: "Checkout tests failing",
  detail: "4 of 12",
  files: ["tests/checkout.test.ts"],
  children: [
    { id: "stripe", title: "Stripe errors", files: ["logs/stripe.log"] },
    { id: "fixtures", title: "Stale fixtures", files: ["fixtures/prices.json"] },
  ],
};

describe("RootCauseTree", () => {
  it("reads the tally, the gates and every hypothesis state", () => {
    render(() => <RootCauseTree failure={failure} />);
    flush();

    expect(screen.getByText("5 hypotheses · 2 ruled out")).toBeInTheDocument();
    expect(
      screen.getByRole("treeitem", { name: "Checkout tests failing, failed, root cause found" }),
    ).toHaveAttribute("data-status", "failed");
    expect(
      screen.getByRole("treeitem", { name: "Coupon ignored, confirmed, all of 2 below" }),
    ).toHaveAttribute("data-status", "confirmed");
    expect(screen.getByRole("treeitem", { name: "Stripe errors, ruled out" })).toHaveTextContent(
      "Ruled out · 0:43",
    );
    expect(screen.getByRole("treeitem", { name: "Cache stale, checking" })).toHaveAttribute(
      "data-status",
      "checking",
    );
    expect(screen.getByTitle("All of these together")).toHaveTextContent("AND");
    expect(screen.getByTitle("Any one of these")).toHaveTextContent("OR");
    expect(screen.getByText("4 of 12")).toBeInTheDocument();
  });

  it("shows the failure tally until something is checked", () => {
    render(() => <RootCauseTree failure={untouched} />);
    flush();

    expect(screen.getByText("2 hypotheses · 0 ruled out")).toBeInTheDocument();
    expect(
      screen.getByRole("treeitem", { name: "Checkout tests failing, failed" }),
    ).toHaveAttribute("aria-selected", "true");
    const panel = screen.getByRole("region", { name: "Evidence" });
    expect(panel).toHaveAttribute("data-status", "failed");
    expect(panel).toHaveTextContent("2 hypotheses to check.");
    expect(panel).not.toHaveTextContent("Root cause");
  });

  it("marks the way up only through confirmed causes", () => {
    render(() => <RootCauseTree failure={failure} />);
    flush();

    expect(screen.getByRole("treeitem", { name: "Sent as amount, root cause" })).toHaveAttribute(
      "data-path",
    );
    expect(
      screen.getByRole("treeitem", { name: "Coupon ignored, confirmed, all of 2 below" }),
    ).toHaveAttribute("data-path");
    expect(screen.getByRole("treeitem", { name: "Stripe errors, ruled out" })).not.toHaveAttribute(
      "data-path",
    );
    expect(document.querySelectorAll(".ui-rctc__line--path").length).toBe(2);
    expect(document.querySelector(".ui-rctc__badge[data-kind='found']")).toHaveTextContent(
      "Cause found",
    );
    expect(document.querySelector(".ui-rctc__badge[data-kind='failed']")).toHaveTextContent(
      "Failed",
    );
    expect(document.querySelector(".ui-rctc__live")).toHaveAttribute("data-on");
    expect(document.querySelector(".ui-rctc__live")).not.toHaveAttribute("aria-hidden");
  });

  it("opens the evidence of a picked card and folds back to the first check", async () => {
    const user = userEvent.setup();
    render(() => <RootCauseTree failure={failure} />);
    flush();

    const percent = screen.getByRole("treeitem", { name: "Sent as amount, root cause" });
    await user.click(percent);
    flush();
    expect(percent).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("treeitem", { name: "Cache stale, checking" })).toHaveAttribute(
      "data-dim",
    );

    const panel = screen.getByRole("region", { name: "Evidence" });
    expect(panel).toHaveAttribute("data-status", "confirmed");
    expect(panel).toHaveTextContent("Sent as amount");
    expect(panel).toHaveTextContent("Root cause · 0:42");
    expect(panel).toHaveTextContent("Diff");
    expect(panel).toHaveTextContent("app/checkout/coupon.ts");
    expect(screen.getByLabelText("Diff")).toHaveTextContent("+ percent_off");

    await user.keyboard("{Enter}");
    flush();
    expect(screen.getByRole("region", { name: "Evidence" })).toHaveTextContent("Cache stale");
    expect(screen.getByRole("region", { name: "Evidence" })).toHaveTextContent(
      "Checking this now…",
    );

    await user.click(percent);
    flush();
    await user.keyboard("{Escape}");
    flush();
    expect(screen.getByRole("region", { name: "Evidence" })).toHaveTextContent("Cache stale");
  });

  it("offers fix and retry on a confirmed root cause only", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(() => (
      <RootCauseTree failure={failure} onAction={onAction} renderTime={(ms) => `${ms / 1000}s`} />
    ));
    flush();

    await user.click(screen.getByRole("treeitem", { name: "Stripe errors, ruled out" }));
    flush();
    expect(screen.queryByRole("button", { name: "Fix it" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("treeitem", { name: "Sent as amount, root cause" }));
    flush();
    expect(screen.getByText("Root cause · 42s")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Fix it" }));
    flush();
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "percent" }), "fix");
    await user.click(screen.getByRole("button", { name: "Retry from here" }));
    flush();
    expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({ id: "percent" }), "retry");
  });

  it("walks the tree with the arrow keys", async () => {
    const user = userEvent.setup();
    render(() => <RootCauseTree failure={failure} />);
    flush();

    const root = screen.getByRole("treeitem", {
      name: "Checkout tests failing, failed, root cause found",
    });
    const coupon = screen.getByRole("treeitem", {
      name: "Coupon ignored, confirmed, all of 2 below",
    });
    root.focus();
    await user.keyboard("{ArrowDown}");
    flush();
    expect(coupon).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(screen.getByRole("treeitem", { name: "Stripe errors, ruled out" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(screen.getByRole("treeitem", { name: "Cache stale, checking" })).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    flush();
    expect(screen.getByRole("treeitem", { name: "Stripe errors, ruled out" })).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    flush();
    expect(coupon).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    flush();
    expect(screen.getByRole("treeitem", { name: "Sent as amount, root cause" })).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    flush();
    expect(screen.getByRole("treeitem", { name: "Cart drops it, ruled out" })).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    flush();
    expect(coupon).toHaveFocus();
    await user.keyboard("{End}");
    flush();
    expect(screen.getByRole("treeitem", { name: "Cache stale, checking" })).toHaveFocus();
    await user.keyboard("{Home}");
    flush();
    expect(root).toHaveFocus();
  });

  it("folds into an indented list when the cards do not fit", () => {
    const clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 320,
    });
    try {
      render(() => <RootCauseTree failure={failure} />);
      flush();
      expect(document.querySelector(".ui-rctc")).toHaveAttribute("data-narrow");
      expect(document.querySelector(".ui-rctc__lines")).toBeNull();
      expect(document.querySelector('[data-id="coupon"] .ui-rctc__gate--inline')).toHaveTextContent(
        "AND",
      );
      expect(
        document.querySelector('[data-id="coupon"] .ui-rctc__gate--inline'),
      ).not.toHaveAttribute("title");
      expect(screen.getByText("2/5 ruled out")).toBeInTheDocument();
      expect(
        screen.getByRole("treeitem", { name: "Sent as amount, root cause" }).getAttribute("style"),
      ).toContain("--ui-rctc-depth: 2");
    } finally {
      if (clientWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", clientWidth);
    }
  });
});
