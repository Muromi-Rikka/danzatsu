import { Component, TemplateRef, ViewChild } from "@angular/core";
import type { OnInit } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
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

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AgentTree> {
  const fixture = TestBed.createComponent(AgentTree);
  fixture.componentRef.setInput("root", run);
  fixture.componentRef.setInput("now", NOW);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<unknown>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function treeItem(fixture: ComponentFixture<unknown>, name: string): HTMLElement | null {
  return (
    [...root(fixture).querySelectorAll<HTMLElement>('[role="treeitem"]')].find(
      (item) => item.getAttribute("aria-label") === name,
    ) ?? null
  );
}

function cardOf(fixture: ComponentFixture<unknown>, name: string): HTMLElement {
  const item = treeItem(fixture, name);
  const card = item?.querySelector<HTMLElement>(".ui-agtc__node");
  if (!card) throw new Error(`no card inside ${name}`);
  return card;
}

function texts(fixture: ComponentFixture<unknown>, selector: string): string[] {
  return [...root(fixture).querySelectorAll<HTMLElement>(selector)].map(
    (item) => item.textContent?.trim() ?? "",
  );
}

function button(fixture: ComponentFixture<unknown>, name: string): HTMLButtonElement {
  const found = [...root(fixture).querySelectorAll<HTMLButtonElement>("button")].find(
    (item) => item.getAttribute("aria-label") === name || item.textContent?.trim() === name,
  );
  if (!found) throw new Error(`no button ${name}`);
  return found;
}

function dialog(fixture: ComponentFixture<unknown>): HTMLElement | null {
  return root(fixture).querySelector<HTMLElement>('[role="dialog"]');
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentTree", () => {
  it("renders the root and its sub-agents with a rolled-up total", () => {
    const fixture = mount();

    expect(treeItem(fixture, "Orchestrator: Running")).not.toBeNull();
    expect(treeItem(fixture, "Researcher: Done")).not.toBeNull();
    expect(treeItem(fixture, "Coder: Needs you")).not.toBeNull();
    expect(texts(fixture, ".ui-agtc__sum").join(" ")).toContain("3 agents");
    expect(texts(fixture, ".ui-agtc__sum-run").join(" ")).toBe("1 running");
    expect(texts(fixture, ".ui-agtc__sum-wait").join(" ")).toBe("1 needs you");
    expect(texts(fixture, ".ui-agtc__amount").filter((text) => text === "$0.89")).toHaveLength(2);
    expect(root(fixture).textContent).toContain("1m 20s");
  });

  it("marks the card status and the branch that holds a waiting agent", () => {
    const fixture = mount();

    expect(root(fixture).querySelector('.ui-agtc__node[data-status="running"]')).not.toBeNull();
    expect(root(fixture).querySelector('.ui-agtc__node[data-status="waiting"]')).not.toBeNull();
    const needs = button(fixture, "1 needs you");
    expect(needs).toHaveAttribute("aria-expanded", "false");
    expect(root(fixture).querySelector(".ui-agtc__sum-btn")).toHaveAttribute(
      "data-kind",
      "waiting",
    );
  });

  it("folds a branch and reports the collapsed ids", async () => {
    const fixture = mount();
    const collapsed: string[][] = [];
    fixture.componentInstance.onCollapsedChange.subscribe((next) => collapsed.push(next));
    const user = userEvent.setup();

    const fold = button(fixture, "Fold the sub-agents of Orchestrator");
    expect(fold).toHaveAttribute("aria-expanded", "true");
    expect(fold).toHaveTextContent("2");

    await user.click(fold);
    fixture.detectChanges();
    expect(collapsed).toEqual([["lead"]]);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(treeItem(fixture, "Coder: Needs you")).toBeNull();
    });
    expect(treeItem(fixture, "Orchestrator: Running")).toHaveAttribute("aria-expanded", "false");
    expect(button(fixture, "Show 2 sub-agents of Orchestrator")).toHaveTextContent("+2");
  });

  it("folds the focused branch with the keyboard", async () => {
    const fixture = mount();
    const collapsed: string[][] = [];
    fixture.componentInstance.onCollapsedChange.subscribe((next) => collapsed.push(next));
    const user = userEvent.setup();

    const fold = button(fixture, "Fold the sub-agents of Orchestrator");
    fold.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();

    expect(collapsed).toEqual([["lead"]]);
  });

  it("follows the controlled collapsed list", () => {
    const fixture = mount({ collapsed: ["lead"] });
    expect(treeItem(fixture, "Researcher: Done")).toBeNull();
  });

  it("selects a card with the keyboard", async () => {
    const selected: TreeAgent[] = [];
    const fixture = mount({ onSelect: (agent: TreeAgent) => selected.push(agent) });
    const user = userEvent.setup();

    const card = cardOf(fixture, "Researcher: Done");
    card.focus();
    await user.keyboard("{Enter}");
    expect(selected[0]).toMatchObject({ id: "research" });
  });

  it("dims every card outside the selected branch", () => {
    const fixture = mount({ selected: "research" });

    expect(root(fixture).querySelector(".ui-agtc")).toHaveAttribute("data-picking");
    expect(root(fixture).querySelectorAll(".ui-agtc__node[data-kept]")).toHaveLength(1);
    expect(cardOf(fixture, "Coder: Needs you")).not.toHaveAttribute("data-kept");
  });

  it("opens the needs-you window, focuses the first answer and resolves", async () => {
    const fixture = mount();
    const resolved: Array<{ agent: TreeAgent; action: string }> = [];
    fixture.componentInstance.onResolve.subscribe((event) => resolved.push(event));
    const user = userEvent.setup();

    await user.click(button(fixture, "1 needs you"));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(dialog(fixture)).not.toBeNull();
    });
    const pending = dialog(fixture)!;
    expect(pending.textContent).toContain("Ship the copy without legal review?");
    expect(document.activeElement).toBe(button(fixture, "Approve"));

    await user.click(button(fixture, "Reject"));
    fixture.detectChanges();
    expect(resolved[0]).toMatchObject({ agent: { id: "build" }, action: "reject" });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(dialog(fixture)).toBeNull();
    });
  });

  it("opens the failed window from the bar and offers a retry", async () => {
    const failed: TreeAgent = {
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
    const fixture = mount({ root: failed });
    const resolved: Array<{ agent: TreeAgent; action: string }> = [];
    fixture.componentInstance.onResolve.subscribe((event) => resolved.push(event));
    const user = userEvent.setup();

    await user.click(button(fixture, "1 failed"));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(dialog(fixture)).not.toBeNull();
    });
    expect(dialog(fixture)!.textContent).toContain("Type error in checkout.ts");
    await user.click(button(fixture, "Retry"));
    expect(resolved[0]).toMatchObject({ agent: { id: "build" }, action: "retry" });
  });

  it("closes the window on Escape", async () => {
    const fixture = mount({ onResolve: () => {} });
    const user = userEvent.setup();

    await user.click(button(fixture, "1 needs you"));
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(dialog(fixture)).not.toBeNull();
    });
    await user.keyboard("{Escape}");
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(dialog(fixture)).toBeNull();
    });
  });

  it("formats every cost with the given formatter", () => {
    const fixture = mount({ renderCost: (usd: number) => `${usd.toFixed(2)} USD` });
    expect(texts(fixture, ".ui-agtc__amount").filter((text) => text === "0.89 USD")).toHaveLength(
      2,
    );
    expect(root(fixture).textContent).toContain("1m 20s");
  });

  it("shows a beside agent and its extra block", () => {
    const fixture = TestBed.createComponent(TreeHost);
    fixture.detectChanges();

    expect(treeItem(fixture, "Reviewer: Done, beside Orchestrator")).not.toBeNull();
    expect(root(fixture).textContent).toContain("Check the copy");
    expect(root(fixture).textContent).toContain("Review notes");
  });
});

@Component({
  imports: [AgentTree],
  template: `
    <ng-template #notes><span>Review notes</span></ng-template>
    <dz-agent-tree [root]="run" [now]="now" [companion]="companion" />
  `,
})
class TreeHost implements OnInit {
  @ViewChild("notes", { read: TemplateRef, static: true }) protected notes!: TemplateRef<unknown>;

  protected readonly run = run;
  protected readonly now = NOW;
  protected companion: TreeAgent = {
    id: "guard",
    name: "Reviewer",
    task: "Check the copy",
    status: "done",
  };

  ngOnInit(): void {
    this.companion = { ...this.companion, extra: this.notes };
  }
}
