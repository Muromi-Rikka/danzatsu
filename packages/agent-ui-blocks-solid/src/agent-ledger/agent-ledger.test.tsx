import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentLedger, type RecordEntry } from "./agent-ledger";

const NOW = Date.UTC(2026, 4, 12, 12);

const ENTRIES: RecordEntry[] = [
  {
    id: "email",
    action: "Sent email",
    target: "3,812 customers",
    system: "HubSpot",
    at: NOW - 10_000,
    detail: "New price and the code LAUNCH20",
    dependsOn: ["price"],
    reversible: false,
  },
  {
    id: "price",
    action: "Changed price",
    target: "Pro plan",
    system: "Stripe",
    at: NOW - 120_000,
    change: ["$29 / month", "$34 / month"],
  },
  {
    id: "deals",
    action: "Updated 212 deals",
    target: "Renewals in Q4",
    system: "HubSpot",
    at: NOW - 60_000,
    change: ["$29 per seat", "$34 per seat"],
    dependsOn: ["price"],
  },
];

const rowOf = (text: string): HTMLElement => {
  const row = screen.getByText(text).closest("li");
  if (!row) throw new Error(`no row for ${text}`);
  return row;
};

describe("AgentLedger", () => {
  it("lists changes newest first, labelled by the title", () => {
    render(() => <AgentLedger entries={ENTRIES} agent="Launch agent" now={NOW} />);

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent("Sent email");
    expect(items[1]).toHaveTextContent("Updated 212 deals");
    expect(items[2]).toHaveTextContent("Changed price");
    expect(screen.getByText("Launch agent")).toBeInTheDocument();
    expect(screen.getByText("$29 / month")).toBeInTheDocument();
    expect(screen.getByText("10s ago")).toBeInTheDocument();

    const list = screen.getByRole("list");
    const title = screen.getByText("Ledger");
    expect(list).toHaveAttribute("aria-labelledby", title.id);
  });

  it("undoes a change together with what builds on it", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    render(() => <AgentLedger entries={ENTRIES} now={NOW} onUndo={onUndo} />);

    await user.click(
      screen.getByRole("button", {
        name: "Undo: Changed price Pro plan – and 2 that build on it",
      }),
    );
    flush();

    expect(onUndo).toHaveBeenCalledWith(["price", "deals"]);
    expect(rowOf("Changed price")).toHaveAttribute("data-undone");
    expect(rowOf("Updated 212 deals")).toHaveAttribute("data-undone");
    expect(
      screen.getByRole("button", { name: "Redo: Changed price Pro plan" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Redo: Updated 212 deals Renewals in Q4" }),
    ).toBeInTheDocument();
    expect(document.querySelector(".ui-ldgc__sum-undone")).toHaveTextContent("2 undone");
  });

  it("shows the time slot as the action slot on hover", async () => {
    const user = userEvent.setup();
    render(() => <AgentLedger entries={ENTRIES} now={NOW} />);

    const row = rowOf("Changed price");
    expect(row.querySelector(".ui-ldgc__time")).toHaveAttribute("data-hide");
    await user.hover(screen.getByRole("button", { name: /Undo: Changed price/ }));
    flush();
    expect(row).toHaveAttribute("data-preview");
  });

  it("flags what builds on a pointed change and what cannot be taken back", () => {
    render(() => <AgentLedger entries={ENTRIES} now={NOW} focusEntry="price" />);

    const also = screen.getByText("Also undone");
    expect(also).toHaveAttribute("data-kind", "also");
    expect(rowOf("Updated 212 deals")).toHaveAttribute("data-chain", "also");

    const retained = screen.getByText("Can't undo");
    expect(retained).toHaveAttribute("data-kind", "kept");
    expect(rowOf("Sent email")).toHaveAttribute("data-chain", "kept");
  });

  it("never offers undo on an irreversible change", () => {
    render(() => <AgentLedger entries={ENTRIES} now={NOW} />);

    expect(screen.queryByRole("button", { name: /Undo: Sent email/ })).not.toBeInTheDocument();
    // It still reports that it cannot be taken back once what it builds on is undone.
    expect(screen.queryByText("Can't undo")).not.toBeInTheDocument();
  });

  it("reads a single detail line when there is no before and after", () => {
    render(() => <AgentLedger entries={ENTRIES} now={NOW} />);

    const detail = screen.getByText("New price and the code LAUNCH20");
    expect(detail).toHaveClass("ui-ldgc__detail");
    expect(rowOf("Changed price").querySelector(".ui-ldgc__arrow")).toHaveAttribute(
      "aria-label",
      "to",
    );
  });

  it("keeps a controlled undone list", async () => {
    const user = userEvent.setup();
    const onRedo = vi.fn();
    render(() => <AgentLedger entries={ENTRIES} now={NOW} reverted={["deals"]} onRedo={onRedo} />);

    expect(document.querySelector(".ui-ldgc__sum-undone")).toHaveTextContent("1 undone");
    await user.click(
      screen.getByRole("button", { name: "Redo: Updated 212 deals Renewals in Q4" }),
    );
    flush();
    expect(document.querySelector(".ui-ldgc__sum-undone")).toHaveTextContent("1 undone");
    expect(rowOf("Updated 212 deals")).toHaveAttribute("data-undone");
  });

  it("focuses through Undo buttons and lights the chain, Enter undoes", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    render(() => <AgentLedger entries={ENTRIES} now={NOW} onUndo={onUndo} />);

    await user.tab();
    flush();
    expect(
      screen.getByRole("button", { name: "Undo: Updated 212 deals Renewals in Q4" }),
    ).toHaveFocus();

    await user.tab();
    flush();
    expect(screen.getByRole("button", { name: /Undo: Changed price/ })).toHaveFocus();
    expect(rowOf("Changed price")).toHaveAttribute("data-preview");
    expect(screen.getByText("Also undone")).toBeInTheDocument();

    await user.keyboard("{Enter}");
    flush();
    expect(onUndo).toHaveBeenCalledWith(["price", "deals"]);
  });

  it("undoes with Space and redoes the same ids", async () => {
    const user = userEvent.setup();
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    render(() => <AgentLedger entries={ENTRIES} now={NOW} onUndo={onUndo} onRedo={onRedo} />);

    await user.tab();
    flush();
    await user.keyboard(" ");
    flush();
    expect(onUndo).toHaveBeenCalledWith(["deals"]);

    await user.keyboard("{Enter}");
    flush();
    expect(onRedo).toHaveBeenCalledWith(["deals"]);
  });

  it("strikes a row and staggers it by display order once undone", async () => {
    const user = userEvent.setup();
    render(() => <AgentLedger entries={ENTRIES} now={NOW} />);

    await user.click(screen.getByRole("button", { name: /Undo: Changed price/ }));
    flush();

    expect(rowOf("Changed price").getAttribute("style")).toContain("--o");
    expect(rowOf("Changed price")).toHaveAttribute("data-undone");
  });
});
