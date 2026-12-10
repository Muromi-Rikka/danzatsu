import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentFleet, type PoolAgent } from "./agent-fleet";

const NOW = 1_700_000_000_000;

const pool: PoolAgent[] = [
  {
    id: "launch",
    name: "Launch lead",
    model: "Opus 5.5",
    avatar: "claude",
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

function mount(
  overrides: Record<string, unknown> = {},
  beforeDetect?: (fixture: ComponentFixture<AgentFleet>) => void,
): ComponentFixture<AgentFleet> {
  const fixture = TestBed.createComponent(AgentFleet);
  fixture.componentRef.setInput("agents", pool);
  fixture.componentRef.setInput("now", NOW);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  beforeDetect?.(fixture);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentFleet>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function text(node: Element | null): string {
  return (node?.textContent ?? "").replace(/\s+/g, " ").trim();
}

function treeItem(fixture: ComponentFixture<AgentFleet>, name: string): HTMLElement {
  return [...root(fixture).querySelectorAll<HTMLElement>('[role="treeitem"]')].find(
    (node) => node.getAttribute("aria-label") === name,
  )!;
}

function dialog(fixture: ComponentFixture<AgentFleet>, name: string): HTMLElement {
  return [...root(fixture).querySelectorAll<HTMLElement>('[role="dialog"]')].find(
    (node) => node.getAttribute("aria-label") === name,
  )!;
}

function buttonNamed(container: ParentNode, name: string): HTMLButtonElement {
  return [...container.querySelectorAll<HTMLButtonElement>("button")].find((node) =>
    text(node).includes(name),
  )!;
}

function mainButton(fixture: ComponentFixture<AgentFleet>, name: string): HTMLButtonElement {
  return [...root(fixture).querySelectorAll<HTMLButtonElement>("button.ui-agfc__main")].find(
    (node) => text(node).includes(name),
  )!;
}

function stepTitle(container: ParentNode, name: string): HTMLElement | undefined {
  return [...container.querySelectorAll<HTMLElement>(".ui-agfc__step-title")].find(
    (node) => text(node) === name,
  );
}

function sayText(fixture: ComponentFixture<AgentFleet>, name: string): HTMLElement | undefined {
  return [...root(fixture).querySelectorAll<HTMLElement>(".ui-agfc__say-text")].find(
    (node) => text(node) === name,
  );
}

describe("AgentFleet", () => {
  it("opens the first agent, labels its tree and fades the other agents", () => {
    const fixture = mount();
    const launch = mainButton(fixture, "Launch lead");
    expect(launch).toHaveAttribute("aria-expanded", "true");
    expect(launch).toHaveAttribute("aria-controls");
    expect(mainButton(fixture, "Support lead")).toHaveAttribute("aria-expanded", "false");

    const tree = root(fixture).querySelector(
      `#${launch.getAttribute("aria-controls")}`,
    ) as HTMLElement;
    expect(tree).toHaveAttribute("role", "tree");
    expect(treeItem(fixture, "Researcher: Done")).toBeInTheDocument();
    expect(treeItem(fixture, "Writer: Needs you")).toBeInTheDocument();
    expect(treeItem(fixture, "Coder: Running")).toBeInTheDocument();
    expect(treeItem(fixture, "Tester: Running")).toBeInTheDocument();
    expect(treeItem(fixture, "Coder: Running")).toHaveAttribute("aria-expanded", "true");
    expect(treeItem(fixture, "Tester: Running")).not.toHaveAttribute("aria-expanded");
  });

  it("folds the open tree and roves focus between the main agents", async () => {
    const fixture = mount();
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    fixture.componentInstance.onOpenChange.subscribe(onOpenChange);

    const launch = mainButton(fixture, "Launch lead");
    await user.click(launch);
    fixture.detectChanges();
    fixture.detectChanges();
    expect(onOpenChange).toHaveBeenLastCalledWith(null);
    expect(launch).toHaveAttribute("aria-expanded", "false");
    expect(root(fixture).querySelector(".ui-agfc__branch[data-leaving]")).not.toBeNull();

    launch.focus();
    await user.keyboard("{ArrowDown}");
    expect(mainButton(fixture, "Support lead")).toHaveFocus();
    await user.keyboard("{End}");
    expect(mainButton(fixture, "Solo")).toHaveFocus();
    await user.keyboard("{ArrowUp}");
    expect(mainButton(fixture, "Market analyst")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(launch).toHaveFocus();
  });

  it("opens the tasks window of a sub-agent, Escape closes it and restores focus", async () => {
    const fixture = mount();
    const user = userEvent.setup();
    const onSelect = vi.fn();
    fixture.componentInstance.onSelect.subscribe(onSelect);
    fixture.detectChanges();

    const card = treeItem(fixture, "Researcher: Done");
    const surface = card.querySelector(".ui-agfc__sub") as HTMLElement;
    expect(surface).toHaveAttribute("aria-haspopup", "dialog");
    expect(surface).toHaveAttribute("aria-expanded", "false");

    await user.click(surface);
    fixture.detectChanges();
    fixture.detectChanges();
    const tasks = dialog(fixture, "Tasks of Researcher");
    expect(surface).toHaveAttribute("aria-expanded", "true");
    expect(stepTitle(tasks, "Diff the plans")).toBeInTheDocument();
    expect(text(tasks)).toContain("1m 30s");
    expect(tasks.querySelectorAll(".ui-agfc__sr")).toHaveLength(2);
    expect(text(tasks)).toContain("2/2 done");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "research" }));

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    fixture.detectChanges();
    expect(root(fixture).querySelector('[role="dialog"]')).toBeNull();
    expect(surface).toHaveFocus();
  });

  it("resolves a waiting sub-agent from its window", async () => {
    const user = userEvent.setup();
    const onResolve = vi.fn();
    const fixture = mount({}, (mounted) => {
      mounted.componentInstance.onResolve.subscribe(onResolve);
    });

    const card = treeItem(fixture, "Writer: Needs you");
    const review = card.querySelector(".ui-agfc__review") as HTMLElement;
    expect(review).toHaveAttribute("aria-hidden", "true");
    await user.click(review);
    fixture.detectChanges();
    fixture.detectChanges();

    const ask = dialog(fixture, "Writer: Needs you");
    expect(text(ask)).toContain("Ship the draft without legal review?");
    const running = ask.querySelector(".ui-agfc__amount")!;
    expect(text(running)).toBe("Running");
    expect(running).toHaveAttribute("data-live");
    await user.click(buttonNamed(ask, "Approve"));
    expect(onResolve).toHaveBeenCalledWith({
      agent: expect.objectContaining({ id: "copy" }),
      action: "approve",
    });
    await user.click(buttonNamed(ask, "Reject"));
    expect(onResolve).toHaveBeenCalledWith({
      agent: expect.objectContaining({ id: "copy" }),
      action: "reject",
    });
  });

  it("spells each branch phrase and sums the whole fleet in the bar", () => {
    const fixture = mount();
    const bar = root(fixture).querySelector(".ui-agfc__sum") as HTMLElement;
    expect(text(bar)).toContain("1 needs you");
    expect(text(bar)).toContain("4 agents / 7 sub-agents");
    expect(text(bar)).toContain("4 running");
    expect(text(bar)).toContain("$2.30");

    expect(sayText(fixture, "1 needs you")).toBeInTheDocument();
    expect(sayText(fixture, "Done")).toBeInTheDocument();
    expect(sayText(fixture, "All 2 done")).toBeInTheDocument();
    expect(sayText(fixture, "No sub-agents")).toBeInTheDocument();
  });

  it("keeps the closing tree until its exit beat, bottom card first", () => {
    vi.useFakeTimers();
    try {
      const fixture = mount();
      mainButton(fixture, "Support lead").click();
      fixture.detectChanges();
      fixture.detectChanges();

      const leaving = root(fixture).querySelector(".ui-agfc__branch[data-leaving]");
      expect(leaving).not.toBeNull();
      expect(leaving?.getAttribute("aria-label")).toBe("Sub-agents of Launch lead");
      const cards = root(fixture).querySelectorAll(".ui-agfc__sub[data-leaving]");
      expect(cards).toHaveLength(4);
      expect(cards[0]?.getAttribute("style")).toContain("animation-delay: 150ms");
      expect(cards[3]?.getAttribute("style")).toContain("animation-delay: 0ms");

      vi.advanceTimersByTime(600);
      fixture.detectChanges();
      fixture.detectChanges();
      expect(root(fixture).querySelector(".ui-agfc__branch[data-leaving]")).toBeNull();
      expect(
        [...root(fixture).querySelectorAll<HTMLElement>('[role="tree"]')].find(
          (node) => node.getAttribute("aria-label") === "Sub-agents of Support lead",
        ),
      ).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  it("swaps the tree even when the parent sends a fresh agents array mid-exit", () => {
    vi.useFakeTimers();
    try {
      const fixture = mount();
      mainButton(fixture, "Support lead").click();
      fixture.detectChanges();
      fixture.detectChanges();
      fixture.componentRef.setInput("agents", [...pool]);
      fixture.detectChanges();
      vi.advanceTimersByTime(500);
      fixture.detectChanges();
      fixture.detectChanges();
      expect(
        [...root(fixture).querySelectorAll<HTMLElement>('[role="tree"]')].find(
          (node) => node.getAttribute("aria-label") === "Sub-agents of Support lead",
        ),
      ).toBeInTheDocument();
      expect(root(fixture).querySelector('[aria-label="Sub-agents of Launch lead"]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("draws a connector for every sub-agent and keeps them when agents update", () => {
    const fixture = mount();
    const hangs = root(fixture).querySelectorAll(".ui-agfc__hang");
    const links = root(fixture).querySelectorAll<SVGPathElement>("path.ui-agfc__link");
    expect(hangs).toHaveLength(4);
    expect(links).toHaveLength(hangs.length);
    for (const link of links) {
      expect(link.getAttribute("d")).toMatch(/^M/);
      expect(link.getAttribute("pathLength")).toBe("1");
    }

    const fresh = (agent: PoolAgent): PoolAgent => ({
      ...agent,
      children: agent.children?.map(fresh),
    });
    const before = [...links];
    fixture.componentRef.setInput("agents", pool.map(fresh));
    fixture.componentRef.setInput("now", NOW + 200);
    fixture.detectChanges();
    fixture.detectChanges();
    const after = [...root(fixture).querySelectorAll("path.ui-agfc__link")];
    expect(after).toHaveLength(before.length);
    for (const [index, node] of before.entries()) expect(after[index]).toBe(node);
  });

  it("shows an empty state and the muted treatment", () => {
    const empty = TestBed.createComponent(AgentFleet);
    empty.componentRef.setInput("agents", []);
    empty.componentRef.setInput("now", NOW);
    empty.detectChanges();
    expect(text(root(empty).querySelector(".ui-agfc__none"))).toBe("No agents at work");
    expect(root(empty).querySelector('[role="tree"]')).toBeNull();
    expect(text(root(empty).querySelector(".ui-agfc__sum"))).toContain("0 agents");
    empty.destroy();

    const muted: PoolAgent[] = [
      {
        ...pool[0]!,
        children: [
          { ...pool[0]!.children![0]!, id: "queued", status: "queued" },
          { ...pool[0]!.children![0]!, id: "stopped", status: "stopped" },
        ],
      },
    ];
    const fixture = TestBed.createComponent(AgentFleet);
    fixture.componentRef.setInput("agents", muted);
    fixture.componentRef.setInput("now", NOW);
    fixture.detectChanges();
    fixture.detectChanges();
    const surfaces = root(fixture).querySelectorAll(".ui-agfc__sub");
    expect(surfaces).toHaveLength(2);
    expect(surfaces[0]).toHaveAttribute("data-status", "queued");
    expect(surfaces[1]).toHaveAttribute("data-status", "stopped");
    expect(
      [...root(fixture).querySelectorAll<HTMLElement>(".ui-agfc__count")].filter(
        (node) => text(node) === "2 tasks",
      ),
    ).toHaveLength(2);
    expect(root(fixture).querySelector(".ui-agfc__link[data-muted]")).not.toBeNull();
  });

  it("marks a branch cost live when a sub-agent still runs", () => {
    const fixture = mount();
    const launch = mainButton(fixture, "Launch lead");
    const amount = launch.querySelector(".ui-agfc__amount")!;
    expect(text(amount)).toBe("$1.64");
    expect(amount).toHaveAttribute("data-live");

    const report = mainButton(fixture, "Market analyst");
    expect(text(report.querySelector(".ui-agfc__amount"))).toBe("$0.48");
    expect(report.querySelector(".ui-agfc__amount")).not.toHaveAttribute("data-live");
    expect(text(mainButton(fixture, "Solo").querySelector(".ui-agfc__say-text"))).toBe(
      "No sub-agents",
    );
  });

  it("gives the single agent its own label in the bar", () => {
    const fixture = mount({ agents: [pool[3]!] });
    const bar = root(fixture).querySelector(".ui-agfc__sum") as HTMLElement;
    expect(text(bar)).toContain("1 agent");
    expect(text(bar)).not.toContain("sub-agent");
    expect(sayText(fixture, "No sub-agents")).toBeInTheDocument();
  });

  it("opens the branch a highlight points at and fades everything off its path", () => {
    const fixture = mount({ highlight: "test" });
    expect(mainButton(fixture, "Support lead")).toHaveAttribute("data-faded");
    expect(mainButton(fixture, "Launch lead")).not.toHaveAttribute("data-faded");
    expect(mainButton(fixture, "Launch lead")).toHaveAttribute("aria-expanded", "true");
    const tree = [...root(fixture).querySelectorAll<HTMLElement>('[role="tree"]')].find(
      (node) => node.getAttribute("aria-label") === "Sub-agents of Launch lead",
    )!;
    const tester = treeItem(fixture, "Tester: Running").querySelector(".ui-agfc__sub");
    const writer = treeItem(fixture, "Writer: Needs you").querySelector(".ui-agfc__sub");
    expect(tester).not.toHaveAttribute("data-faded");
    expect(writer).toHaveAttribute("data-faded");
  });

  it("counts the tasks done in the window", async () => {
    const fixture = mount();
    const user = userEvent.setup();
    const surface = treeItem(fixture, "Researcher: Done").querySelector(
      ".ui-agfc__sub",
    ) as HTMLElement;
    await user.click(surface);
    fixture.detectChanges();
    fixture.detectChanges();
    const tasks = dialog(fixture, "Tasks of Researcher");
    expect(stepTitle(tasks, "Open each pricing page")).toBeInTheDocument();
    expect(text(tasks)).toContain("12s");
  });
});
