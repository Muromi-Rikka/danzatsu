import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { AgentTree, type TreeAgent } from "./agent-tree";

const NOW = 1_000_000;

const run: TreeAgent = {
  id: "lead",
  name: "Orchestrator",
  model: "Opus 5.5",
  task: "Launch the new pricing page",
  status: "running",
  cost: 0.42,
  started: NOW - 80_000,
  children: [
    {
      id: "research",
      name: "Researcher",
      task: "Compare five competitors",
      status: "done",
      cost: 0.29,
      started: NOW - 70_000,
      ended: NOW - 25_000,
    },
    {
      id: "build",
      name: "Coder",
      task: "Build the page",
      status: "waiting",
      ask: "Ship the copy without legal review?",
      cost: 0.18,
      started: NOW - 60_000,
    },
  ],
};

function cardOf(name: string): HTMLElement {
  const item = screen.getByRole("treeitem", { name });
  const card = item.querySelector<HTMLElement>(".ui-agtc__node");
  if (!card) throw new Error(`no card inside ${name}`);
  return card;
}

describe("AgentTree", () => {
  it("renders the root and its sub-agents with a rolled-up total", () => {
    render(() => <AgentTree root={run} now={NOW} />);
    flush();

    expect(screen.getByRole("treeitem", { name: "Orchestrator: Running" })).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { name: "Researcher: Done" })).toBeInTheDocument();
    expect(screen.getByRole("treeitem", { name: "Coder: Needs you" })).toBeInTheDocument();
    expect(screen.getAllByText(/3 agents/).length).toBe(1);
    expect(screen.getAllByText(/1 running/).length).toBe(1);
    expect(screen.getAllByText(/1 needs you/).length).toBe(1);
    expect(screen.getAllByText("$0.89").length).toBe(2);
    expect(screen.getByText(/1m 20s/)).toBeInTheDocument();
  });

  it("marks the card status and the branch that holds a waiting agent", () => {
    const { container } = render(() => <AgentTree root={run} now={NOW} />);
    flush();

    expect(container.querySelector('.ui-agtc__node[data-status="running"]')).toBeInTheDocument();
    expect(container.querySelector('.ui-agtc__node[data-status="waiting"]')).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "1 needs you" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(container.querySelector(".ui-agtc__sum-btn")).toHaveAttribute("data-kind", "waiting");
  });

  it("folds a branch and reports the collapsed ids", async () => {
    const user = userEvent.setup();
    const onCollapsedChange = vi.fn();
    render(() => <AgentTree root={run} now={NOW} onCollapsedChange={onCollapsedChange} />);
    flush();

    const fold = screen.getByRole("button", { name: "Fold the sub-agents of Orchestrator" });
    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(fold).toHaveTextContent("2");

    await user.click(fold);
    flush();
    expect(onCollapsedChange).toHaveBeenCalledWith(["lead"]);
    await waitFor(() =>
      expect(screen.queryByRole("treeitem", { name: "Coder: Needs you" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("treeitem", { name: "Orchestrator: Running" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(
      screen.getByRole("button", { name: "Show 2 sub-agents of Orchestrator" }),
    ).toHaveTextContent("+2");
  });

  it("folds the focused branch with the keyboard", async () => {
    const user = userEvent.setup();
    const onCollapsedChange = vi.fn();
    render(() => <AgentTree root={run} now={NOW} onCollapsedChange={onCollapsedChange} />);
    flush();

    screen.getByRole("button", { name: "Fold the sub-agents of Orchestrator" }).focus();
    await user.keyboard("{Enter}");
    flush();

    expect(onCollapsedChange).toHaveBeenCalledWith(["lead"]);
  });

  it("follows the controlled collapsed list", () => {
    render(() => <AgentTree root={run} now={NOW} collapsed={["lead"]} />);
    flush();
    expect(screen.queryByRole("treeitem", { name: "Researcher: Done" })).not.toBeInTheDocument();
  });

  it("selects a card with the keyboard", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(() => <AgentTree root={run} now={NOW} onSelect={onSelect} />);
    flush();

    cardOf("Researcher: Done").focus();
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "research" }));
  });

  it("dims every card outside the selected branch", () => {
    const { container } = render(() => <AgentTree root={run} now={NOW} selected="research" />);
    flush();

    expect(container.querySelector(".ui-agtc")).toHaveAttribute("data-picking");
    expect(container.querySelectorAll(".ui-agtc__node[data-kept]").length).toBe(1);
    expect(cardOf("Coder: Needs you")).not.toHaveAttribute("data-kept");
  });

  it("opens the needs-you window, focuses the first answer and resolves", async () => {
    const user = userEvent.setup();
    const onResolve = vi.fn();
    render(() => <AgentTree root={run} now={NOW} onResolve={onResolve} />);
    flush();

    await user.click(screen.getByRole("button", { name: "1 needs you" }));
    flush();
    const pending = screen.getByRole("dialog", { name: "Agents that need you" });
    expect(pending).toHaveTextContent("Ship the copy without legal review?");
    expect(screen.getByRole("button", { name: "Approve" })).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Reject" }));
    flush();
    expect(onResolve).toHaveBeenCalledWith(expect.objectContaining({ id: "build" }), "reject");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens the failed window from the bar and offers a retry", async () => {
    const user = userEvent.setup();
    const onResolve = vi.fn();
    const tree: TreeAgent = {
      ...run,
      children: [
        run.children![0]!,
        {
          id: "build",
          name: "Coder",
          task: "Build the page",
          status: "failed",
          error: "Type error in checkout.ts",
          cost: 0.18,
        },
      ],
    };
    render(() => <AgentTree root={tree} now={NOW} onResolve={onResolve} />);
    flush();

    await user.click(screen.getByRole("button", { name: "1 failed" }));
    flush();
    expect(screen.getByRole("dialog", { name: "Agents that failed" })).toHaveTextContent(
      "Type error in checkout.ts",
    );
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(onResolve).toHaveBeenCalledWith(expect.objectContaining({ id: "build" }), "retry");
  });

  it("closes the window on Escape", async () => {
    const user = userEvent.setup();
    render(() => <AgentTree root={run} now={NOW} onResolve={() => {}} />);
    flush();

    await user.click(screen.getByRole("button", { name: "1 needs you" }));
    flush();
    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("formats every cost with the given formatter", () => {
    render(() => <AgentTree root={run} now={NOW} renderCost={(usd) => `${usd.toFixed(2)} USD`} />);
    flush();
    expect(screen.getAllByText("0.89 USD").length).toBe(2);
    expect(screen.getByText(/1m 20s/)).toBeInTheDocument();
  });

  it("shows a beside agent and its extra block", () => {
    render(() => (
      <AgentTree
        root={run}
        now={NOW}
        companion={{
          id: "guard",
          name: "Reviewer",
          task: "Check the copy",
          status: "done",
          extra: <span>Review notes</span>,
        }}
      />
    ));
    flush();

    expect(
      screen.getByRole("treeitem", { name: "Reviewer: Done, beside Orchestrator" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Check the copy")).toBeInTheDocument();
    expect(screen.getByText("Review notes")).toBeInTheDocument();
  });
});
