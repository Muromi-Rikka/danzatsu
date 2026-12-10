import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { RootCauseTree, type Cause, type CauseAction } from "./root-cause-tree";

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

function mount(
  tree: Cause & { detail?: string },
  overrides: Record<string, unknown> = {},
  act?: (cause: Cause, action: CauseAction) => void,
): ComponentFixture<RootCauseTree> {
  const fixture = TestBed.createComponent(RootCauseTree);
  fixture.componentRef.setInput("failure", tree);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  if (act) fixture.componentInstance.onAction.subscribe((event) => act(event.cause, event.action));
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<RootCauseTree>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function treeitem(fixture: ComponentFixture<RootCauseTree>, label: string): HTMLElement {
  const found = [...root(fixture).querySelectorAll<HTMLElement>("[role=treeitem]")].find(
    (item) => item.getAttribute("aria-label") === label,
  );
  if (!found) throw new Error(`no treeitem labelled ${label}`);
  return found;
}

function region(fixture: ComponentFixture<RootCauseTree>): HTMLElement {
  return root(fixture).querySelector<HTMLElement>(".ui-rctc__panel")!;
}

function buttonByText(fixture: ComponentFixture<RootCauseTree>, text: string): HTMLElement {
  const found = [...root(fixture).querySelectorAll<HTMLElement>("button")].find(
    (button) => button.textContent?.trim() === text,
  );
  if (!found) throw new Error(`no button saying ${text}`);
  return found;
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("RootCauseTree", () => {
  it("reads the tally, the gates and every hypothesis state", () => {
    const fixture = mount(failure);

    expect(root(fixture).querySelector(".ui-rctc__sum")).toHaveTextContent(
      "5 hypotheses · 2 ruled out",
    );
    expect(treeitem(fixture, "Checkout tests failing, failed, root cause found")).toHaveAttribute(
      "data-status",
      "failed",
    );
    expect(treeitem(fixture, "Coupon ignored, confirmed, all of 2 below")).toHaveAttribute(
      "data-status",
      "confirmed",
    );
    expect(treeitem(fixture, "Stripe errors, ruled out")).toHaveTextContent("Ruled out · 0:43");
    expect(treeitem(fixture, "Cache stale, checking")).toHaveAttribute("data-status", "checking");
    expect(root(fixture).querySelector("[title='All of these together']")).toHaveTextContent("AND");
    expect(root(fixture).querySelector("[title='Any one of these']")).toHaveTextContent("OR");
    expect(root(fixture).querySelector(".ui-rctc__detail")).toHaveTextContent("4 of 12");
  });

  it("shows the failure tally until something is checked", () => {
    const fixture = mount(untouched);

    expect(root(fixture).querySelector(".ui-rctc__sum")).toHaveTextContent(
      "2 hypotheses · 0 ruled out",
    );
    expect(treeitem(fixture, "Checkout tests failing, failed")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    const panel = region(fixture);
    expect(panel).toHaveAttribute("data-status", "failed");
    expect(panel).toHaveTextContent("2 hypotheses to check.");
    expect(panel).not.toHaveTextContent("Root cause");
    expect(panel.querySelector(".ui-rctc__panel-meta")).toBeNull();
  });

  it("marks the way up only through confirmed causes", () => {
    const fixture = mount(failure);

    expect(treeitem(fixture, "Sent as amount, root cause")).toHaveAttribute("data-path");
    expect(treeitem(fixture, "Coupon ignored, confirmed, all of 2 below")).toHaveAttribute(
      "data-path",
    );
    expect(treeitem(fixture, "Stripe errors, ruled out")).not.toHaveAttribute("data-path");
    expect(root(fixture).querySelectorAll(".ui-rctc__line--path").length).toBe(2);
    expect(root(fixture).querySelector(".ui-rctc__badge[data-kind='found']")).toHaveTextContent(
      "Cause found",
    );
    expect(root(fixture).querySelector(".ui-rctc__badge[data-kind='failed']")).toHaveTextContent(
      "Failed",
    );
    expect(root(fixture).querySelector(".ui-rctc__live")).toHaveAttribute("data-on");
    expect(root(fixture).querySelector(".ui-rctc__live")).not.toHaveAttribute("aria-hidden");
  });

  it("reuses the panel, cards and state spans when a tick only changes statuses", () => {
    const fixture = mount(failure);
    const panel = region(fixture);
    const meta = root(fixture).querySelector(".ui-rctc__panel-meta")!;
    const stripe = treeitem(fixture, "Stripe errors, ruled out");
    const state = stripe.querySelector(".ui-rctc__state")!;

    const next: Cause & { detail?: string } = {
      ...failure,
      children: failure.children!.map((cause) => ({ ...cause })),
    };
    next.children![1]!.status = "checking";
    fixture.componentRef.setInput("failure", next);
    fixture.detectChanges();

    expect(region(fixture)).toBe(panel);
    expect(root(fixture).querySelector(".ui-rctc__panel-meta")).toBe(meta);
    expect(treeitem(fixture, "Stripe errors, checking")).toBe(stripe);
    expect(stripe.querySelector(".ui-rctc__state")).toBe(state);
    expect(state).toHaveClass("ui-rctc__state--live");
  });

  it("opens the evidence of a picked card and folds back to the first check", async () => {
    const user = userEvent.setup();
    const fixture = mount(failure);

    const percent = treeitem(fixture, "Sent as amount, root cause");
    await user.click(percent);
    fixture.detectChanges();
    expect(percent).toHaveAttribute("aria-selected", "true");
    expect(treeitem(fixture, "Cache stale, checking")).toHaveAttribute("data-dim");

    const panel = region(fixture);
    expect(panel).toHaveAttribute("data-status", "confirmed");
    expect(panel).toHaveTextContent("Sent as amount");
    expect(panel).toHaveTextContent("Root cause · 0:42");
    expect(panel).toHaveTextContent("Diff");
    expect(panel).toHaveTextContent("app/checkout/coupon.ts");
    expect(root(fixture).querySelector("pre.ui-rctc__code")).toHaveTextContent("+ percent_off");

    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(region(fixture)).toHaveTextContent("Cache stale");
    expect(region(fixture)).toHaveTextContent("Checking this now…");

    await user.click(percent);
    fixture.detectChanges();
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(region(fixture)).toHaveTextContent("Cache stale");
  });

  it("offers fix and retry on a confirmed root cause only", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const fixture = mount(failure, { renderTime: (ms: number) => `${ms / 1000}s` }, onAction);

    await user.click(treeitem(fixture, "Stripe errors, ruled out"));
    fixture.detectChanges();
    expect(root(fixture).querySelectorAll("button[class*='ui-rctc__btn']").length).toBe(0);

    await user.click(treeitem(fixture, "Sent as amount, root cause"));
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-rctc__panel-meta")).toHaveTextContent(
      "Root cause · 42s",
    );
    await user.click(buttonByText(fixture, "Fix it"));
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "percent" }), "fix");
    await user.click(buttonByText(fixture, "Retry from here"));
    expect(onAction).toHaveBeenLastCalledWith(expect.objectContaining({ id: "percent" }), "retry");
  });

  it("walks the tree with the arrow keys", async () => {
    const user = userEvent.setup();
    const fixture = mount(failure);

    const rootItem = treeitem(fixture, "Checkout tests failing, failed, root cause found");
    const coupon = treeitem(fixture, "Coupon ignored, confirmed, all of 2 below");
    rootItem.focus();
    await user.keyboard("{ArrowDown}");
    expect(coupon).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(treeitem(fixture, "Stripe errors, ruled out")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(treeitem(fixture, "Cache stale, checking")).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(treeitem(fixture, "Stripe errors, ruled out")).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(coupon).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(treeitem(fixture, "Sent as amount, root cause")).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(treeitem(fixture, "Cart drops it, ruled out")).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(coupon).toHaveFocus();
    await user.keyboard("{End}");
    expect(treeitem(fixture, "Cache stale, checking")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(rootItem).toHaveFocus();
  });

  it("folds into an indented list when the cards do not fit", () => {
    const clientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientWidth");
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 320,
    });
    try {
      const fixture = mount(failure);
      expect(root(fixture).querySelector(".ui-rctc")).toHaveAttribute("data-narrow");
      expect(root(fixture).querySelector(".ui-rctc__lines")).toBeNull();
      const gate = root(fixture).querySelector("[data-id='coupon'] .ui-rctc__gate--inline");
      expect(gate).toHaveTextContent("AND");
      expect(gate).not.toHaveAttribute("title");
      expect(root(fixture).querySelector(".ui-rctc__sum")).toHaveTextContent("2/5 ruled out");
      expect(treeitem(fixture, "Sent as amount, root cause").getAttribute("style")).toContain(
        "--ui-rctc-depth: 2",
      );
    } finally {
      if (clientWidth) Object.defineProperty(HTMLElement.prototype, "clientWidth", clientWidth);
    }
  });
});
