import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AwaySummary, type AwayItem, type AwaySummaryProps } from "./away-summary";

const NOW = 1_700_000_000_000;

const items: [AwayItem, AwayItem, AwayItem] = [
  { id: "1", title: "Approve the migration", kind: "needs-you", detail: "blocked 12m" },
  { id: "2", title: "Lint pass", kind: "failed", detail: "2 errors" },
  { id: "3", title: "Docs sweep", kind: "done" },
];

function view(props: Partial<AwaySummaryProps> = {}) {
  return render(AwaySummary, {
    props: { since: NOW - 134 * 60_000, now: NOW, items, ...props },
  });
}

function foldEls(container: Element) {
  return container.querySelectorAll<HTMLElement>(".ui-awc__fold");
}

describe("AwaySummary", () => {
  it("names the region and counts items by kind", () => {
    view();

    expect(screen.getByRole("region", { name: "While you were away" })).toBeInTheDocument();
    expect(screen.getByLabelText("1 needs you, 1 failed, 1 done")).toBeInTheDocument();
    expect(screen.getByText("2h 14m")).toBeInTheDocument();
  });

  it("orders what needs you first, then failed, then done", () => {
    view({ items: [items[2], items[1], items[0]] });

    const rows = document.querySelectorAll<HTMLElement>(".ui-awc__rows .ui-awc__row");
    expect(rows[0]?.dataset.kind).toBe("needs-you");
    expect(rows[1]?.dataset.kind).toBe("failed");
    expect(rows[2]?.dataset.kind).toBe("done");
  });

  it("pages through the rows and moves focus to the first revealed action", async () => {
    const user = userEvent.setup();
    const { container } = view({ limit: 2 });

    const extra = container.querySelector<HTMLElement>(".ui-awc__extra");
    expect(extra?.hasAttribute("data-open")).toBe(false);
    expect(container.querySelector(".ui-awc__extra-in")?.hasAttribute("inert")).toBe(true);

    await user.click(screen.getByRole("button", { name: "Show 1 more" }));

    expect(extra?.hasAttribute("data-open")).toBe(true);
    expect(container.querySelector(".ui-awc__extra-in")?.hasAttribute("inert")).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Open: Docs sweep" }));
    expect(screen.getByRole("button", { name: "Show less" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });

  it("dispatches the item action and reports it working until it settles", async () => {
    const user = userEvent.setup();
    const gate = Promise.withResolvers<void>();
    const onAction = vi.fn(() => gate.promise);
    view({ onAction });

    const decide = screen.getByRole("button", { name: "Decide: Approve the migration" });
    await user.click(decide);

    expect(onAction).toHaveBeenCalledWith("1", items[0]);
    expect(decide).toHaveAttribute("aria-busy", "true");
    expect(decide).toHaveAttribute("aria-disabled", "true");
    expect(decide.querySelector(".ui-awc__spin")).not.toBeNull();

    gate.resolve();
    await vi.waitFor(() => expect(decide).not.toHaveAttribute("aria-busy"));
  });

  it("leaves a row without a button when its action is false", () => {
    view({ items: [{ id: "x", title: "Quiet row", kind: "done", action: false }] });

    expect(screen.getByText("Quiet row")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Quiet row/ })).not.toBeInTheDocument();
  });

  it("folds to the divider on Got it and opens from the divider", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    const { container } = view({ onDismiss });

    await user.click(screen.getByRole("button", { name: "Got it" }));
    expect(onDismiss).toHaveBeenCalledTimes(1);

    const [dividerFold, cardFold] = foldEls(container);
    expect(dividerFold?.hasAttribute("data-open")).toBe(true);
    expect(cardFold?.hasAttribute("data-open")).toBe(false);
    expect(dividerFold?.querySelector(".ui-awc__fold-in")?.hasAttribute("inert")).toBe(false);
    expect(cardFold?.querySelector(".ui-awc__fold-in")?.hasAttribute("inert")).toBe(true);
    expect(screen.getByRole("button", { name: /You were away 2h 14m · 3 updates/ })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: /You were away/ }));
    expect(cardFold?.hasAttribute("data-open")).toBe(true);
    expect(screen.getByRole("button", { name: "Decide: Approve the migration" })).toHaveFocus();
  });

  it("folds on Escape and returns focus to the action it came from", async () => {
    const user = userEvent.setup();
    const { container } = view();

    const decide = screen.getByRole("button", { name: "Decide: Approve the migration" });
    decide.focus();
    await user.keyboard("{Escape}");

    expect(foldEls(container)[1]?.hasAttribute("data-open")).toBe(false);
    const divider = screen.getByRole("button", { name: /You were away/ });
    expect(divider).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(decide).toHaveFocus();
  });

  it("folds from outside and takes focus off the card", async () => {
    const mounted = view();
    const container = mounted.container;
    const decide = screen.getByRole("button", { name: "Decide: Approve the migration" });
    decide.focus();

    await mounted.rerender({ since: NOW - 134 * 60_000, now: NOW, items, collapsed: true });

    expect(foldEls(container)[1]?.hasAttribute("data-open")).toBe(false);
    expect(screen.getByRole("button", { name: /You were away/ })).toHaveFocus();
  });

  it("opens from a default folded state", () => {
    const { container } = view({ defaultCollapsed: true });

    expect(foldEls(container)[0]?.hasAttribute("data-open")).toBe(true);
    expect(foldEls(container)[1]?.hasAttribute("data-open")).toBe(false);
  });

  it("says nothing happened when there are no items", () => {
    view({ items: [] });

    expect(document.querySelector(".ui-awc__empty")).not.toBeNull();
  });

  it("announces a changed item in the live region", async () => {
    const mounted = view();

    await mounted.rerender({
      since: NOW - 134 * 60_000,
      now: NOW,
      items: [{ ...items[0], kind: "done", detail: "Answered: Kafka" }, items[1], items[2]],
    });

    expect(screen.getByRole("status")).toHaveTextContent(
      "Approve the migration: done. Nothing needs you",
    );
  });

  it("announces a newly added item alongside its kind", async () => {
    const mounted = view();

    await mounted.rerender({
      since: NOW - 134 * 60_000,
      now: NOW,
      items: [...items, { id: "4", title: "Nightly build", kind: "failed" }],
    });

    expect(screen.getByRole("status")).toHaveTextContent("Nightly build: failed. 1 needs you");
  });

  it("does not mark a synchronous action as working", async () => {
    const user = userEvent.setup();
    view({ onAction: () => {} });

    const retry = screen.getByRole("button", { name: "Retry: Lint pass" });
    await user.click(retry);

    expect(retry).not.toHaveAttribute("aria-busy");
  });

  it("uses the clock style and the custom action labels it is given", () => {
    const { container } = view({
      timeStyle: "clock",
      locale: "en-US",
      now: new Date(NOW),
      labels: { action: { "needs-you": "Answer" } },
    });

    const clock = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(
      NOW - 134 * 60_000,
    );
    expect(container.querySelector(".ui-awc__when")?.textContent).toContain(`since ${clock}`);
    expect(
      screen.getByRole("button", { name: "Answer: Approve the migration" }),
    ).toBeInTheDocument();
  });
});
