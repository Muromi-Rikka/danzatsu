import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  AgentCrew,
  type TeamAgent,
  type TeamProject,
  type TeamRelay,
  type TeamSteerAction,
} from "./agent-crew";

const NOW = 1_000_000;

const team: TeamAgent = {
  id: "lead",
  name: "Lead",
  status: "active",
  activity: "Planning the fix",
  context: 0.18,
  contextLimit: 200_000,
  model: "Claude Opus",
  task: "Fix the checkout crash",
  started: NOW - 60_000,
  tools: [{ name: "Linear" }],
  children: [
    {
      id: "researcher",
      name: "Researcher",
      status: "idle",
      activity: "Waiting for work",
      context: 0.04,
      contextLimit: 200_000,
      tools: [
        { name: "Linear" },
        { name: "Notion" },
        { name: "GitHub" },
        { name: "Vercel" },
        { name: "Figma" },
      ],
      children: [
        {
          id: "web",
          name: "Web search",
          status: "idle",
          activity: "Idle",
          context: 0.02,
          contextLimit: 64_000,
        },
      ],
    },
    {
      id: "coder",
      name: "Coder",
      status: "waiting",
      activity: "Guard empty carts?",
      task: "Guard empty carts before charging",
      last: { from: "Lead", text: "Guard empty carts before charging" },
      children: [],
    },
  ],
};

const projects: TeamProject[] = [
  { id: "checkout", name: "Fix the checkout crash", working: 1 },
  { id: "search", name: "Ship search filters", attention: 2 },
];

interface Steer {
  agent: TeamAgent;
  action: TeamSteerAction;
  message?: string;
}

@Component({
  selector: "dz-agent-crew-test",
  imports: [AgentCrew],
  template: `
    <dz-agent-crew
      [root]="root()"
      [relays]="relays()"
      [projects]="projects()"
      [project]="project()"
      (onSteer)="steered.push($event)"
      (onProjectChange)="projectChanges.push($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly root = input.required<TeamAgent>();
  readonly relays = input<TeamRelay[]>([]);
  readonly projects = input<TeamProject[]>([]);
  readonly project = input<string>();
  readonly steered: Steer[] = [];
  readonly projectChanges: string[] = [];
  readonly selected = signal<string[]>([]);
}

function create(inputs: Record<string, unknown> = {}): ComponentFixture<TestHost> {
  const fixture = TestBed.createComponent(TestHost);
  fixture.componentRef.setInput("root", team);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function attach(fixture: ComponentFixture<TestHost>): void {
  document.body.appendChild(fixture.nativeElement);
}

function node(container: HTMLElement, name: string): HTMLElement {
  const match = [...container.querySelectorAll<HTMLElement>(".ui-acrc__node")].find((el) =>
    el.getAttribute("aria-label")?.startsWith(`${name}:`),
  );
  if (!match) throw new Error(`No card for ${name}`);
  return match;
}

function cards(fixture: ComponentFixture<TestHost>): HTMLElement[] {
  return [...fixture.nativeElement.querySelectorAll<HTMLElement>(".ui-acrc__node")];
}

function button(text: string): HTMLButtonElement {
  const match = [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (el) => el.textContent?.trim() === text,
  );
  if (!match) throw new Error(`No button ${text}`);
  return match;
}

describe("AgentCrew", () => {
  it("renders the crew as a tree with a summary", () => {
    const fixture = create();

    const labels = cards(fixture).map((el) => el.getAttribute("aria-label")?.split(":")[0]);
    expect(labels).toEqual(["Lead", "Researcher", "Web search", "Coder"]);
    const items = fixture.nativeElement.querySelectorAll<HTMLElement>('[role="treeitem"]');
    expect(items.length).toBeGreaterThanOrEqual(4);
    expect(fixture.nativeElement.textContent).toContain("1 working");
    expect(fixture.nativeElement.textContent).toContain("4 agents");
    expect(fixture.nativeElement.textContent).toContain("1 needs you");
  });

  it("names each card with its status, activity and context", () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    expect(node(root, "Lead")).toHaveAttribute(
      "aria-label",
      "Lead: Working, Planning the fix, context 18%",
    );
    expect(node(root, "Web search")).toHaveAttribute(
      "aria-label",
      "Web search: Idle, Idle, context 2%",
    );
    expect(node(root, "Lead")).toHaveAttribute("aria-haspopup", "dialog");
  });

  it("opens the details dialog from the keyboard and closes it with Escape", async () => {
    const user = userEvent.setup();
    const fixture = create();
    attach(fixture);
    const root = fixture.nativeElement as HTMLElement;
    const card = node(root, "Lead");
    card.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector<HTMLElement>(".ui-acrc__panel");
    expect(dialog).not.toBeNull();
    expect(dialog).toHaveAttribute("role", "dialog");
    expect(dialog).toHaveAttribute("aria-label", "Lead – details");
    expect(dialog).toHaveTextContent("Fix the checkout crash");
    expect(card).toHaveAttribute("aria-expanded", "true");

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-acrc__panel")).toBeNull();
    expect(card).toHaveAttribute("aria-expanded", "false");
    await vi.waitFor(() => expect(document.activeElement).toBe(card));
  });

  it("steers an agent from its details dialog and announces it", async () => {
    const user = userEvent.setup();
    const fixture = create();
    attach(fixture);
    const host = fixture.componentInstance;

    await user.click(node(fixture.nativeElement, "Lead"));
    fixture.detectChanges();
    await user.click(button("Pause"));
    fixture.detectChanges();

    expect(host.steered.at(-1)?.action).toBe("pause");
    expect(host.steered.at(-1)?.agent.id).toBe("lead");
    expect(fixture.nativeElement.querySelector(".ui-acrc__sr")).toHaveTextContent("Paused Lead");
  });

  it("sends a message to the open agent", async () => {
    const user = userEvent.setup();
    const fixture = create();
    attach(fixture);
    const host = fixture.componentInstance;

    await user.click(node(fixture.nativeElement, "Coder"));
    fixture.detectChanges();
    await user.click(button("Message"));
    fixture.detectChanges();
    const input = document.querySelector<HTMLInputElement>('[aria-label="Message to Coder"]')!;
    await user.type(input, "Guard empty carts{Enter}");
    fixture.detectChanges();

    expect(host.steered.at(-1)?.action).toBe("message");
    expect(host.steered.at(-1)?.message).toBe("Guard empty carts");
    expect(fixture.nativeElement.querySelector(".ui-acrc__sr")).toHaveTextContent(
      "Sent to Coder: Guard empty carts",
    );
  });

  it("walks the cards with the arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    const fixture = create();
    attach(fixture);
    const root = fixture.nativeElement as HTMLElement;

    const lead = node(root, "Lead");
    const researcher = node(root, "Researcher");
    const web = node(root, "Web search");
    const coder = node(root, "Coder");

    lead.focus();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(researcher);
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(web);
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(coder);
    await user.keyboard("{Home}");
    fixture.detectChanges();
    expect(document.activeElement).toBe(lead);
    expect(lead).toHaveAttribute("tabindex", "0");
    expect(coder).toHaveAttribute("tabindex", "-1");
  });

  it("switches projects from the listbox", async () => {
    const user = userEvent.setup();
    const fixture = create({ projects, project: "checkout" });
    attach(fixture);
    const host = fixture.componentInstance;

    await user.click(document.querySelector<HTMLElement>('[aria-label^="Project:"]')!);
    fixture.detectChanges();
    expect(document.querySelector('[role="listbox"][aria-label="Projects"]')).not.toBeNull();

    await user.keyboard("{ArrowDown}{Enter}");
    fixture.detectChanges();
    expect(host.projectChanges.at(-1)).toBe("search");
    await vi.waitFor(() => expect(document.querySelector('[role="listbox"]')).toBeNull());
  });

  it("lights the hop and announces a new handoff", async () => {
    const fixture = create();
    fixture.componentRef.setInput("relays", [
      { id: "h1", from: "lead", to: "coder", label: "Guard empty carts" },
    ]);
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector(".ui-acrc__sr")).toHaveTextContent(
        "Lead handed to Coder: Guard empty carts",
      );
    });
    expect(node(fixture.nativeElement, "Coder").querySelector(".ui-acrc__got")).not.toBeNull();
  });

  it("lights only the card each handoff reaches, at any depth", async () => {
    const fixture = create();
    fixture.componentRef.setInput("relays", [{ id: "h1", from: "lead", to: "researcher" }]);
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector(".ui-acrc__sr")).toHaveTextContent(
        "Lead handed to Researcher",
      );
    });
    expect(node(fixture.nativeElement, "Researcher").querySelector(".ui-acrc__got")).not.toBeNull();
    expect(node(fixture.nativeElement, "Web search").querySelector(".ui-acrc__got")).toBeNull();

    fixture.componentRef.setInput("relays", [
      { id: "h1", from: "lead", to: "researcher" },
      { id: "h2", from: "researcher", to: "web" },
    ]);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        node(fixture.nativeElement, "Web search").querySelector(".ui-acrc__got"),
      ).not.toBeNull();
    });
  });

  it("renders the overflow tool tile and the last handoff line", () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector(".ui-acrc__tool--more")).toHaveTextContent("+2");
    expect(root.querySelector(".ui-acrc__last")).toHaveTextContent("Guard empty carts");
  });

  it("keeps the controlled project selection", () => {
    const fixture = create({ projects, project: "search" });
    const trigger = fixture.nativeElement.querySelector<HTMLElement>('[aria-label^="Project:"]')!;

    expect(trigger).toHaveAttribute("aria-label", "Project: Ship search filters");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(
      fixture.nativeElement.querySelector('[role="tree"][aria-label="Agents"]'),
    ).not.toBeNull();
  });
});
