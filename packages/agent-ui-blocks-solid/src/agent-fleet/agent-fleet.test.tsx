import { flush } from "solid-js";
import { render, screen, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentFleet, type PoolAgent } from "./agent-fleet";
import { renderWithProps } from "../test-utils";

const NOW = 1_700_000_000_000;

const pool: PoolAgent[] = [
  {
    id: "launch",
    name: "Launch lead",
    model: "Opus 5.5",
    avatar: <span aria-hidden="true">CL</span>,
    task: "Launch the new pricing page",
    status: "running",
    cost: 0.43,
    started: NOW - 840_000,
    tools: ["slack", "notion", "github"],
    children: [
      {
        id: "research",
        name: "Researcher",
        task: "Compare five competitors",
        status: "done",
        cost: 0.31,
        started: NOW - 780_000,
        ended: NOW - 360_000,
        steps: [
          { title: "Open each pricing page", took: 12_000 },
          { title: "Diff the plans", tool: "notion", took: 90_000 },
        ],
      },
      {
        id: "copy",
        name: "Writer",
        task: "Write the plan copy",
        status: "waiting",
        ask: "Ship the draft without legal review?",
        cost: 0.18,
        started: NOW - 720_000,
        steps: [{ title: "Draft the hero", status: "running" }],
      },
      {
        id: "build",
        name: "Coder",
        task: "Build the page",
        status: "running",
        cost: 0.65,
        started: NOW - 660_000,
        steps: [
          { title: "Scaffold the page", status: "running" },
          { title: "Wire the prices", status: "stopped" },
        ],
        children: [
          {
            id: "test",
            name: "Tester",
            task: "Run the checkout tests",
            status: "running",
            cost: 0.07,
            started: NOW - 180_000,
          },
        ],
      },
    ],
  },
  {
    id: "support",
    name: "Support lead",
    task: "Answer the open tickets",
    status: "running",
    cost: 0.12,
    started: NOW - 1_560_000,
    children: [
      {
        id: "triage",
        name: "Triage",
        task: "Sort the inbox",
        status: "done",
        cost: 0.04,
        started: NOW - 900_000,
        ended: NOW - 600_000,
      },
    ],
  },
  {
    id: "report",
    name: "Market analyst",
    task: "Write the weekly report",
    status: "done",
    cost: 0.21,
    started: NOW - 3_000_000,
    ended: NOW - 480_000,
    children: [
      {
        id: "scrape",
        name: "Scraper",
        task: "Read the changelogs",
        status: "done",
        cost: 0.08,
        started: NOW - 2_900_000,
        ended: NOW - 2_100_000,
      },
      {
        id: "edit",
        name: "Editor",
        task: "Write the brief",
        status: "done",
        cost: 0.19,
        started: NOW - 2_000_000,
        ended: NOW - 900_000,
      },
    ],
  },
  { id: "solo", name: "Solo", task: "No crew here", status: "queued", cost: 0.02 },
];

const mainButton = (name: RegExp) => screen.getByRole("button", { name });

describe("AgentFleet", () => {
  it("opens the first agent, labels its tree and fades the other agents", () => {
    render(() => <AgentFleet agents={pool} now={NOW} />);
    flush();

    const launch = mainButton(/Launch lead/);
    expect(launch).toHaveAttribute("aria-expanded", "true");
    expect(launch).toHaveAttribute("aria-controls");
    expect(mainButton(/Support lead/)).toHaveAttribute("aria-expanded", "false");

    const tree = screen.getByRole("tree", { name: "Sub-agents of Launch lead" });
    expect(tree).toHaveAttribute("id", launch.getAttribute("aria-controls"));
    expect(within(tree).getByRole("treeitem", { name: "Researcher: Done" })).toBeInTheDocument();
    expect(within(tree).getByRole("treeitem", { name: "Writer: Needs you" })).toBeInTheDocument();
    expect(within(tree).getByRole("treeitem", { name: "Coder: Running" })).toBeInTheDocument();
    expect(within(tree).getByRole("treeitem", { name: "Tester: Running" })).toBeInTheDocument();
    expect(within(tree).getByRole("treeitem", { name: "Coder: Running" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    expect(within(tree).getByRole("treeitem", { name: "Tester: Running" })).not.toHaveAttribute(
      "aria-expanded",
    );
  });

  it("folds the open tree and roves focus between the main agents", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(() => <AgentFleet agents={pool} now={NOW} onOpenChange={onOpenChange} />);
    flush();

    const launch = mainButton(/Launch lead/);
    await user.click(launch);
    flush();
    expect(onOpenChange).toHaveBeenLastCalledWith(null);
    expect(launch).toHaveAttribute("aria-expanded", "false");
    expect(document.querySelector(".ui-agfc__branch[data-leaving]")).not.toBeNull();

    launch.focus();
    await user.keyboard("{ArrowDown}");
    flush();
    const support = mainButton(/Support lead/);
    expect(support).toHaveFocus();
    await user.keyboard("{End}");
    flush();
    expect(mainButton(/Solo/)).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    flush();
    expect(mainButton(/Market analyst/)).toHaveFocus();
    await user.keyboard("{Home}");
    flush();
    expect(launch).toHaveFocus();
  });

  it("opens the tasks window of a sub-agent, Escape closes it and restores focus", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(() => <AgentFleet agents={pool} now={NOW} onSelect={onSelect} />);
    flush();

    const card = screen.getByRole("treeitem", { name: "Researcher: Done" });
    const surface = card.querySelector<HTMLElement>(".ui-agfc__sub")!;
    expect(surface).toHaveAttribute("aria-haspopup", "dialog");
    expect(surface).toHaveAttribute("aria-expanded", "false");

    await user.click(surface);
    flush();
    const dialog = screen.getByRole("dialog", { name: "Tasks of Researcher" });
    expect(surface).toHaveAttribute("aria-expanded", "true");
    expect(within(dialog).getByText("Diff the plans")).toBeInTheDocument();
    expect(within(dialog).getByText("1m 30s")).toBeInTheDocument();
    expect(within(dialog).getAllByText("Done,")).toHaveLength(2);
    expect(within(dialog).getByText("2/2 done")).toBeInTheDocument();
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "research" }));

    await user.keyboard("{Escape}");
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(surface).toHaveFocus();
  });

  it("resolves a waiting sub-agent from its window", async () => {
    const user = userEvent.setup();
    const onResolve = vi.fn();
    render(() => <AgentFleet agents={pool} now={NOW} onResolve={onResolve} />);
    flush();

    const card = screen.getByRole("treeitem", { name: "Writer: Needs you" });
    const review = card.querySelector<HTMLElement>(".ui-agfc__review")!;
    expect(review).toHaveAttribute("aria-hidden", "true");
    await user.click(review);
    flush();

    const dialog = screen.getByRole("dialog", { name: "Writer: Needs you" });
    expect(within(dialog).getByText("Ship the draft without legal review?")).toBeInTheDocument();
    expect(within(dialog).getByText("Running")).toHaveAttribute("data-live");
    await user.click(within(dialog).getByRole("button", { name: "Approve" }));
    expect(onResolve).toHaveBeenCalledWith(expect.objectContaining({ id: "copy" }), "approve");
    await user.click(within(dialog).getByRole("button", { name: "Reject" }));
    expect(onResolve).toHaveBeenCalledWith(expect.objectContaining({ id: "copy" }), "reject");
  });

  it("spells each branch phrase and sums the whole fleet in the bar", () => {
    render(() => <AgentFleet agents={pool} now={NOW} />);
    flush();

    const bar = document.querySelector<HTMLElement>(".ui-agfc__sum")!;
    expect(within(bar).getByText("1 needs you")).toBeInTheDocument();
    expect(within(bar).getByText("4 agents / 7 sub-agents")).toBeInTheDocument();
    expect(within(bar).getByText("4 running")).toBeInTheDocument();
    expect(within(bar).getByText("$2.30")).toBeInTheDocument();

    expect(screen.getByText("1 needs you", { selector: ".ui-agfc__say-text" })).toBeInTheDocument();
    expect(screen.getByText("Done", { selector: ".ui-agfc__say-text" })).toBeInTheDocument();
    expect(screen.getByText("All 2 done", { selector: ".ui-agfc__say-text" })).toBeInTheDocument();
    expect(
      screen.getByText("No sub-agents", { selector: ".ui-agfc__say-text" }),
    ).toBeInTheDocument();
  });

  it("keeps the closing tree until its exit beat, bottom card first", async () => {
    vi.useFakeTimers();
    try {
      render(() => <AgentFleet agents={pool} now={NOW} />);
      flush();

      mainButton(/Support lead/).click();
      flush();
      const leaving = document.querySelector(".ui-agfc__branch[data-leaving]");
      expect(leaving).not.toBeNull();
      expect(leaving?.getAttribute("aria-label")).toBe("Sub-agents of Launch lead");
      const cards = document.querySelectorAll(".ui-agfc__sub[data-leaving]");
      expect(cards).toHaveLength(4);
      expect(cards[0]?.getAttribute("style")).toContain("animation-delay: 150ms");
      expect(cards[3]?.getAttribute("style")).toContain("animation-delay: 0ms");

      vi.advanceTimersByTime(600);
      flush();
      expect(document.querySelector(".ui-agfc__branch[data-leaving]")).toBeNull();
      expect(screen.getByRole("tree", { name: "Sub-agents of Support lead" })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("swaps the tree even when the parent sends a fresh agents array mid-exit", async () => {
    vi.useFakeTimers();
    try {
      const { rerender } = renderWithProps(
        (props) => <AgentFleet agents={props().agents} now={NOW} />,
        { agents: pool },
      );
      flush();
      mainButton(/Support lead/).click();
      flush();
      rerender({ agents: [...pool] });
      vi.advanceTimersByTime(500);
      flush();
      expect(screen.getByRole("tree", { name: "Sub-agents of Support lead" })).toBeInTheDocument();
      expect(
        screen.queryByRole("tree", { name: "Sub-agents of Launch lead" }),
      ).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps the agent rows and wires when the parent sends fresh agent objects every tick", () => {
    const fresh = (agent: PoolAgent): PoolAgent => ({
      ...agent,
      children: agent.children?.map(fresh),
    });
    const { rerender } = renderWithProps(
      (props) => <AgentFleet agents={props().agents} now={NOW} />,
      { agents: pool },
    );
    flush();

    const mains = [...document.querySelectorAll(".ui-agfc__main")];
    const hangs = [...document.querySelectorAll(".ui-agfc__hang")];
    const links = [...document.querySelectorAll("path.ui-agfc__link")];
    expect(mains).toHaveLength(4);
    expect(hangs).toHaveLength(4);
    expect(links.length).toBeGreaterThan(0);

    rerender({ agents: pool.map(fresh) });
    rerender({ agents: pool.map(fresh) });

    const nextMains = [...document.querySelectorAll(".ui-agfc__main")];
    const nextHangs = [...document.querySelectorAll(".ui-agfc__hang")];
    const nextLinks = [...document.querySelectorAll("path.ui-agfc__link")];
    expect(nextMains).toHaveLength(mains.length);
    expect(nextHangs).toHaveLength(hangs.length);
    expect(nextLinks.length).toBeGreaterThan(0);
    mains.forEach((node, index) => expect(nextMains[index]).toBe(node));
    hangs.forEach((node, index) => expect(nextHangs[index]).toBe(node));
    links.forEach((node, index) => expect(nextLinks[index]).toBe(node));
    expect(document.querySelector(".ui-agfc__amount")).toHaveTextContent("$2.30");
  });

  it("shows an empty state and the muted treatment", () => {
    const { unmount } = render(() => <AgentFleet agents={[]} now={NOW} />);
    flush();
    expect(document.querySelector(".ui-agfc__none")?.textContent).toBe("No agents at work");
    expect(screen.queryByRole("tree")).not.toBeInTheDocument();
    expect(screen.getByText("0 agents")).toBeInTheDocument();
    unmount();

    const muted: PoolAgent[] = [
      {
        ...pool[0]!,
        children: [
          { ...pool[0]!.children![0]!, id: "queued", status: "queued" },
          { ...pool[0]!.children![0]!, id: "stopped", status: "stopped" },
        ],
      },
    ];
    render(() => <AgentFleet agents={muted} now={NOW} />);
    flush();
    const surfaces = document.querySelectorAll(".ui-agfc__sub");
    expect(surfaces).toHaveLength(2);
    expect(surfaces[0]).toHaveAttribute("data-status", "queued");
    expect(surfaces[1]).toHaveAttribute("data-status", "stopped");
    expect(screen.getAllByText("2 tasks")).toHaveLength(2);
    expect(document.querySelector(".ui-agfc__link[data-muted]")).not.toBeNull();
  });

  it("marks a branch cost live when a sub-agent still runs", () => {
    render(() => <AgentFleet agents={pool} now={NOW} />);
    flush();

    const launch = mainButton(/Launch lead/);
    const amount = launch.querySelector(".ui-agfc__amount")!;
    expect(amount).toHaveTextContent("$1.64");
    expect(amount).toHaveAttribute("data-live");

    const report = mainButton(/Market analyst/);
    expect(report.querySelector(".ui-agfc__amount")).toHaveTextContent("$0.48");
    expect(report.querySelector(".ui-agfc__amount")).not.toHaveAttribute("data-live");
    expect(mainButton(/Solo/).querySelector(".ui-agfc__say-text")).toHaveTextContent(
      "No sub-agents",
    );
  });

  it("gives the single agent its own label in the bar", () => {
    render(() => <AgentFleet agents={[pool[3]!]} now={NOW} />);
    flush();

    const bar = document.querySelector<HTMLElement>(".ui-agfc__sum")!;
    expect(within(bar).getByText("1 agent")).toBeInTheDocument();
    expect(within(bar).queryByText(/sub-agent/)).not.toBeInTheDocument();
    expect(
      screen.getByText("No sub-agents", { selector: ".ui-agfc__say-text" }),
    ).toBeInTheDocument();
  });

  it("opens the branch a highlight points at and fades everything off its path", () => {
    render(() => <AgentFleet agents={pool} now={NOW} highlight="test" />);
    flush();

    expect(mainButton(/Support lead/)).toHaveAttribute("data-faded");
    expect(mainButton(/Launch lead/)).not.toHaveAttribute("data-faded");
    expect(mainButton(/Launch lead/)).toHaveAttribute("aria-expanded", "true");
    const tree = screen.getByRole("tree", { name: "Sub-agents of Launch lead" });
    const tester = within(tree)
      .getByRole("treeitem", { name: "Tester: Running" })
      .querySelector(".ui-agfc__sub");
    const writer = within(tree)
      .getByRole("treeitem", { name: "Writer: Needs you" })
      .querySelector(".ui-agfc__sub");
    expect(tester).not.toHaveAttribute("data-faded");
    expect(writer).toHaveAttribute("data-faded");
  });
});
