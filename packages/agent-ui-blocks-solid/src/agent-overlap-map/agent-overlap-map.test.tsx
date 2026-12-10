import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { renderWithProps } from "../test-utils";
import { AgentOverlapMap, type OverlapConflict, type OverlapPerson } from ".";

const people: OverlapPerson[] = [
  { id: "priya", name: "Priya Nair", note: "Pricing page" },
  { id: "lena", name: "Lena Vogel", note: "Billing emails" },
  { id: "jonas", name: "Jonas Weber", note: "Onboarding flow" },
];

const conflicts: OverlapConflict[] = [
  {
    id: "c1",
    label: "Contradicts",
    title: "Priya raises the Pro limit to 50 seats while Lena keeps 25",
    severity: "high",
    sides: [
      { personId: "priya", agentName: "Claude Code", harness: "claude-code" },
      { personId: "lena", agentName: "Codex", harness: "codex" },
    ],
  },
  {
    id: "c2",
    label: "Touches",
    title: "Both edit the plan picker",
    severity: "low",
    sides: [
      { personId: "jonas", agentName: "Gemini" },
      { personId: "lena", agentName: "Codex", harness: "codex" },
    ],
  },
];

function draw(extra: Partial<Parameters<typeof AgentOverlapMap>[0]> = {}) {
  return renderWithProps(
    (props) => (
      <AgentOverlapMap
        people={people}
        conflicts={conflicts}
        harnesses={{ "claude-code": { name: "Claude Code" } }}
        {...props()}
      />
    ),
    extra,
  );
}

describe("AgentOverlapMap", () => {
  it("names every agent with its overlap count", () => {
    draw();
    expect(
      screen.getByRole("button", { name: "Priya Nair’s Claude Code, 1 overlap" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Lena Vogel’s Codex, 2 overlaps" }),
    ).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });

  it("labels every conflict with its badge and its sentence", () => {
    draw();
    expect(
      screen.getByRole("button", {
        name: "Contradicts – Priya raises the Pro limit to 50 seats while Lena keeps 25",
      }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Severity").textContent).toContain("Needs a decision");
    expect(screen.getByLabelText("Severity").textContent).toContain("Minor");
  });

  it("opens a conflict card with the severity in words", async () => {
    const onSelectConflict = vi.fn();
    const user = userEvent.setup();
    draw({ onSelectConflict });
    await user.click(screen.getByRole("button", { name: /^Contradicts –/ }));
    flush();
    expect(onSelectConflict).toHaveBeenCalledWith("c1");
    const card = screen.getByRole("dialog", { name: "Contradicts details" });
    expect(card.textContent).toContain("Needs a decision");
    expect(card.textContent).toContain("Priya Nair");
  });

  it("lists the people nobody overlaps with as in sync", () => {
    draw({ conflicts: [conflicts[0]!] });
    expect(screen.getByText("Jonas Weber is in sync")).toBeInTheDocument();
  });

  it("opens an agent card and closes it again on Escape", async () => {
    const onSelectPerson = vi.fn();
    const user = userEvent.setup();
    draw({ onSelectPerson });
    const agent = screen.getByRole("button", { name: "Lena Vogel’s Codex, 2 overlaps" });
    await user.click(agent);
    flush();
    expect(onSelectPerson).toHaveBeenCalledWith("lena");
    const card = screen.getByRole("dialog", { name: "Lena Vogel’s Codex" });
    expect(card.textContent).toContain("Billing emails");
    expect(card.textContent).toContain("Touches");
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(agent);
  });

  it("keeps one card open at a time", async () => {
    const user = userEvent.setup();
    draw();
    await user.click(screen.getByRole("button", { name: /^Contradicts –/ }));
    flush();
    expect(screen.getByRole("dialog", { name: "Contradicts details" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Priya Nair’s Claude Code, 1 overlap" }));
    flush();
    expect(screen.queryByRole("dialog", { name: "Contradicts details" })).toBeNull();
    expect(screen.getByRole("dialog", { name: "Priya Nair’s Claude Code" })).toBeInTheDocument();
  });

  it("says so when nobody overlaps", () => {
    draw({ conflicts: [] });
    expect(
      screen.getByText("No overlaps right now – everyone’s agents are in sync"),
    ).toBeInTheDocument();
  });

  it("follows the selected prop when the caller owns the state", async () => {
    const onSelectConflict = vi.fn();
    const user = userEvent.setup();
    draw({ selectedConflictId: "c1", onSelectConflict });
    expect(screen.getByRole("dialog", { name: "Contradicts details" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /^Contradicts –/ }));
    flush();
    expect(onSelectConflict).toHaveBeenCalledWith(null);
    expect(screen.getByRole("dialog", { name: "Contradicts details" })).toBeInTheDocument();
  });
});
