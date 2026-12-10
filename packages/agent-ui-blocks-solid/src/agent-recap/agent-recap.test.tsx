import { flush } from "solid-js";
import { fireEvent, render, screen, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentRecap, type RecapEvent } from "./agent-recap";

const SINCE = Date.UTC(2026, 4, 12, 8);
const AT = (minutes: number) => SINCE + minutes * 60_000;

const EVENTS: RecapEvent[] = [
  {
    id: "e1",
    at: AT(20),
    kind: "needs",
    title: "Approve the pricing migration",
    detail: "Three files changed, one test fails.",
    action: "Approve",
    doneLabel: "Approved",
  },
  {
    id: "e2",
    at: AT(42),
    kind: "failed",
    title: "Crawl the docs site",
    detail: "Blocked by a 403 after 214 pages.",
  },
  { id: "e3", at: AT(60), kind: "done", title: "Rebuilt the search index" },
  { id: "e4", at: AT(90), kind: "done", title: "Shipped 4 pull requests" },
  { id: "e5", at: AT(65), kind: "done", title: "Wrote the release notes" },
  { id: "e6", at: AT(75), kind: "done", title: "Answered 12 support threads" },
];

const card = (id: string): HTMLElement => {
  const node = document.querySelector<HTMLElement>(`[data-card-id="${id}"]`);
  if (!node) throw new Error(`no card ${id}`);
  return node;
};

describe("AgentRecap", () => {
  it("renders lanes with full counts and the limited cards", () => {
    const { container } = render(() => (
      <AgentRecap events={EVENTS} since={SINCE} until={AT(120)} limit={2} replay={0} />
    ));
    flush();

    const section = screen.getByRole("region", { name: "While you were away" });
    expect(section).toHaveClass("ui-rcp");
    expect(section).toHaveAttribute("style", expect.stringContaining("--ui-rcp-limit"));

    const needs = screen.getByRole("heading", { name: /Needs you/ });
    expect(within(needs).getByText("1")).toHaveClass("ui-rcp__lane-n");
    const failed = screen.getByRole("heading", { name: /Failed/ });
    expect(within(failed).getByText("1")).toBeInTheDocument();
    const done = screen.getByRole("heading", { name: /Done/ });
    expect(within(done).getByText("4")).toBeInTheDocument();

    expect(container.querySelectorAll(".ui-rcp__card")).toHaveLength(4);
    expect(container.querySelector(".ui-rcp__lane[data-kind='needs']")).not.toBeNull();
    expect(container.querySelector(".ui-rcp__lane[data-kind='failed']")).not.toBeNull();
    expect(container.querySelector(".ui-rcp__lane[data-kind='done']")).not.toBeNull();

    expect(screen.getByRole("list", { name: "Summary" })).toHaveTextContent(/4\s*done/i);
    expect(screen.getByRole("list", { name: "Summary" })).toHaveTextContent(/1\s*need you/i);
    expect(screen.getByRole("list", { name: "Summary" })).toHaveTextContent(/1\s*failed/i);
  });

  it("marks revealed dots and seen cards once the replay has run", () => {
    const { container } = render(() => (
      <AgentRecap events={EVENTS} since={SINCE} until={AT(120)} replay={0} />
    ));
    flush();

    expect(container.querySelectorAll(".ui-rcp__dot")).toHaveLength(6);
    expect(container.querySelectorAll(".ui-rcp__dot[data-on='true']")).toHaveLength(6);
    expect(container.querySelectorAll(".ui-rcp__card[data-seen='true']")).toHaveLength(5);
    expect(container.querySelector(".ui-rcp__line")).not.toBeNull();
    expect(container.querySelector(".ui-rcp__area")).not.toBeNull();
  });

  it("moves through Review and the main action with the keyboard, then focuses Undo", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn<() => Promise<void>>(() => Promise.resolve());
    render(() => (
      <AgentRecap
        events={EVENTS}
        since={SINCE}
        until={AT(120)}
        onAction={onAction}
        onUndo={vi.fn()}
        replay={0}
      />
    ));
    flush();

    const review = screen.getByRole("button", { name: "Review: Approve the pricing migration" });
    const main = screen.getByRole("button", { name: "Approve: Approve the pricing migration" });

    review.focus();
    await user.tab();
    expect(main).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "e1" }), "primary");
    const undo = await screen.findByRole("button", { name: "Undo: Approve the pricing migration" });
    expect(undo).toHaveFocus();
    expect(screen.getByText("Approved: Approve the pricing migration")).toBeInTheDocument();
    expect(card("e1")).toHaveAttribute("data-state", "resolved");
  });

  it("runs the main action with Space as well", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(() => (
      <AgentRecap events={EVENTS} since={SINCE} until={AT(120)} onAction={onAction} replay={0} />
    ));
    flush();

    screen.getByRole("button", { name: "Retry: Crawl the docs site" }).focus();
    await user.keyboard(" ");

    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "e2" }), "primary");
  });

  it("puts a rejected action back with the original buttons", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn<() => Promise<never>>(() => Promise.reject(new Error("nope")));
    render(() => (
      <AgentRecap events={EVENTS} since={SINCE} until={AT(120)} onAction={onAction} replay={0} />
    ));
    flush();

    await user.click(screen.getByRole("button", { name: "Retry: Crawl the docs site" }));

    expect(await screen.findByText("Crawl the docs site did not go through.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry: Crawl the docs site" })).not.toBeDisabled();
    expect(card("e2")).toHaveAttribute("data-state", "open");
  });

  it("offers Review as a second action for needs-you cards", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(() => (
      <AgentRecap events={EVENTS} since={SINCE} until={AT(120)} onAction={onAction} replay={0} />
    ));
    flush();

    await user.click(screen.getByRole("button", { name: "Review: Approve the pricing migration" }));

    expect(onAction).toHaveBeenCalledWith(expect.objectContaining({ id: "e1" }), "review");
    expect(card("e1")).toHaveAttribute("data-state", "resolved");
  });

  it("undoes and redoes through the supplied handlers", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    render(() => (
      <AgentRecap
        events={[{ id: "d1", at: AT(30), kind: "done", title: "Indexed the handbook" }]}
        since={SINCE}
        until={AT(120)}
        onUndo={onUndo}
        onRedo={onRedo}
        replay={0}
      />
    ));
    flush();

    expect(screen.getByText("Nothing needs you.")).toBeInTheDocument();
    expect(screen.getByText("Nothing failed.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo: Indexed the handbook" }));
    expect(onUndo).toHaveBeenCalledWith(expect.objectContaining({ id: "d1" }));
    expect(card("d1")).toHaveAttribute("data-state", "undone");
    const redo = screen.getByRole("button", { name: "Redo: Indexed the handbook" });
    expect(redo).toHaveFocus();

    await user.click(redo);
    expect(onRedo).toHaveBeenCalledWith(expect.objectContaining({ id: "d1" }));
    expect(card("d1")).toHaveAttribute("data-state", "resolved");
    expect(screen.getByRole("button", { name: "Undo: Indexed the handbook" })).toBeInTheDocument();
  });

  it("shows the busy state until the action settles", async () => {
    const user = userEvent.setup();
    let settle: (() => void) | undefined;
    const onAction = vi.fn(() => {
      const gate = Promise.withResolvers<void>();
      settle = gate.resolve;
      return gate.promise;
    });
    const onUndo = vi.fn();
    render(() => (
      <AgentRecap
        events={EVENTS}
        since={SINCE}
        until={AT(120)}
        onAction={onAction}
        onUndo={onUndo}
        replay={0}
      />
    ));
    flush();

    await user.click(
      screen.getByRole("button", { name: "Approve: Approve the pricing migration" }),
    );
    const main = screen.getByRole("button", { name: "Approve: Approve the pricing migration" });
    expect(main).toBeDisabled();
    expect(main).toHaveAttribute("aria-busy", "true");
    expect(main.querySelector(".ui-rcp__spin")).not.toBeNull();

    settle?.();
    expect(
      await screen.findByRole("button", { name: "Undo: Approve the pricing migration" }),
    ).toBeInTheDocument();
  });

  it("lights a dot and shows its tip when a card is pointed at", () => {
    const { container } = render(() => (
      <AgentRecap events={EVENTS} since={SINCE} until={AT(120)} replay={0} />
    ));
    flush();

    fireEvent.pointerEnter(card("e1"), { pointerType: "mouse" });
    flush();

    const hot = container.querySelectorAll(".ui-rcp__dot[data-hot='true']");
    expect(hot).toHaveLength(1);
    expect(card("e1")).toHaveAttribute("data-hot", "true");
  });

  it("renders a logo mark per event and a count tag only where one exists", () => {
    render(() => (
      <AgentRecap
        events={EVENTS.map((event) =>
          event.id === "e3"
            ? Object.assign({}, event, { logo: <svg data-testid="logo" />, count: 38 })
            : event,
        )}
        since={SINCE}
        until={AT(120)}
        replay={0}
      />
    ));
    flush();

    expect(screen.getAllByTestId("logo")).toHaveLength(1);
    expect(card("e3").querySelector(".ui-rcp__tag")).toHaveTextContent("38");
    expect(card("e1").querySelector(".ui-rcp__tag")).toBeNull();
  });
});
