import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentOrgChart, type OrgEscalation, type OrgNode } from "./agent-org-chart";

const nodes: OrgNode[] = [
  { id: "lena", kind: "person", name: "Lena Hoffmann", role: "Operations lead" },
  { id: "noah", kind: "person", name: "Noah Bennett", role: "Support lead", parent: "lena" },
  {
    id: "triage",
    kind: "agent",
    name: "Triage",
    model: "Haiku 4.5",
    status: "working",
    parent: "noah",
    task: "Sorting 38 new tickets",
    tools: [{ name: "Linear" }, { name: "Slack" }, { name: "Notion" }, { name: "Figma" }],
  },
  {
    id: "refunds",
    kind: "agent",
    name: "Refunds",
    model: "Sonnet 4.5",
    status: "idle",
    parent: "noah",
  },
];

@Component({
  selector: "dz-agent-org-chart-test",
  imports: [AgentOrgChart],
  template: `
    <dz-agent-org-chart
      [nodes]="nodes()"
      [escalations]="escalations()"
      [title]="title()"
      (onApprove)="approved.push($event)"
      (onReply)="replied.push($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly nodes = input.required<readonly OrgNode[]>();
  readonly escalations = input<readonly OrgEscalation[]>([]);
  readonly title = input("Org chart");
  readonly approved: OrgEscalation[] = [];
  readonly replied: OrgEscalation[] = [];
}

function create(inputs: Record<string, unknown> = {}): ComponentFixture<TestHost> {
  const fixture = TestBed.createComponent(TestHost);
  fixture.componentRef.setInput("nodes", nodes);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function attach(fixture: ComponentFixture<TestHost>): void {
  document.body.appendChild(fixture.nativeElement);
}

function card(container: HTMLElement, name: string): HTMLElement {
  const match = [...container.querySelectorAll<HTMLElement>(".ui-aocc__card")].find((el) =>
    el.getAttribute("aria-label")?.startsWith(`${name},`),
  );
  if (!match) throw new Error(`No card for ${name}`);
  return match;
}

describe("AgentOrgChart", () => {
  it("renders the chart as a tree with levels, roles, models and tool names", () => {
    const fixture = create({ title: "Operations" });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[role="tree"][aria-labelledby]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain("Operations");
    const lena = card(root, "Lena Hoffmann");
    expect(lena).toHaveAttribute("aria-level", "1");
    expect(lena).toHaveAttribute("aria-expanded", "true");
    expect(lena.getAttribute("aria-label")).toContain("Operations lead");
    expect(lena.getAttribute("aria-label")).toContain("leads 1");

    const triage = card(root, "Triage");
    expect(triage).toHaveAttribute("aria-level", "3");
    expect(triage.getAttribute("aria-label")).toContain("Haiku 4.5");
    expect(triage.getAttribute("aria-label")).toContain("Working");
    expect(triage.getAttribute("aria-label")).toContain("uses Linear, Slack, Notion, Figma");

    expect(root.textContent).toContain("2 people");
    expect(root.textContent).toContain("1/2 working");
    expect(text(root, "+1")).toBe(true);
  });

  it("renders how many agents each person owns", () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    expect(text(root, "Owns 2 agents")).toBe(true);
    expect(text(root, "Leads 1 person")).toBe(true);
  });

  it("moves between cards with the arrow keys, Home and End", async () => {
    const user = userEvent.setup();
    const fixture = create();
    attach(fixture);
    const root = fixture.nativeElement as HTMLElement;

    const lena = card(root, "Lena Hoffmann");
    lena.focus();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(card(root, "Noah Bennett"));
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toBe(card(root, "Triage"));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(card(root, "Refunds"));
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement).toBe(card(root, "Triage"));
    await user.keyboard("{ArrowUp}");
    expect(document.activeElement).toBe(card(root, "Noah Bennett"));
    await user.keyboard("{End}");
    expect(document.activeElement).toBe(card(root, "Refunds"));
    await user.keyboard("{Home}");
    expect(document.activeElement).toBe(card(root, "Lena Hoffmann"));
  });

  it("opens the details with Enter, focuses Approve and closes with Escape", async () => {
    const user = userEvent.setup();
    const fixture = create({
      escalations: [{ id: "e1", from: "triage", label: "Refund 200 tickets?" }],
    });
    attach(fixture);
    const root = fixture.nativeElement as HTMLElement;
    const noah = card(root, "Noah Bennett");
    noah.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    const dialog = root.querySelector<HTMLElement>('[role="dialog"]');
    expect(dialog).not.toBeNull();
    expect(dialog).toHaveAttribute("aria-label", "Noah Bennett – details");
    await vi.waitFor(() =>
      expect(
        [...root.querySelectorAll("button")].find((el) => el.textContent?.trim() === "Approve"),
      ).toHaveFocus(),
    );

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
    expect(noah).toHaveFocus();
  });

  it("closes the details on a second Enter", async () => {
    const user = userEvent.setup();
    const fixture = create();
    attach(fixture);
    const root = fixture.nativeElement as HTMLElement;
    const triage = card(root, "Triage");
    triage.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"]')).not.toBeNull();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });

  it("answers an escalation once, from the owner's card", async () => {
    const user = userEvent.setup();
    const fixture = create({
      escalations: [{ id: "e1", from: "triage", label: "Refund 200 tickets?" }],
    });
    attach(fixture);
    const root = fixture.nativeElement as HTMLElement;
    const host = fixture.componentInstance;

    expect(text(root, "Triage asks")).toBe(true);
    const noah = card(root, "Noah Bennett");
    expect(noah).toHaveAttribute("data-ask");
    expect(noah.getAttribute("aria-label")).toContain("1 request waiting");
    expect(card(root, "Triage")).not.toHaveAttribute("data-ask");

    await user.click(noah);
    fixture.detectChanges();
    expect(text(root, "Refund 200 tickets?")).toBe(true);
    await user.click(button(root, "Approve"));
    fixture.detectChanges();
    expect(host.approved.at(-1)?.id).toBe("e1");
    await user.click(button(root, "Reply"));
    fixture.detectChanges();
    expect(host.replied.at(-1)?.id).toBe("e1");
  });

  it("shows owner, current task and the pending ask in the details", async () => {
    const user = userEvent.setup();
    const fixture = create({
      escalations: [{ id: "e1", from: "triage", label: "Refund 200 tickets?" }],
    });
    attach(fixture);
    const root = fixture.nativeElement as HTMLElement;

    await user.click(card(root, "Triage"));
    fixture.detectChanges();
    const dialog = root.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog.textContent).toContain("Owner");
    expect(dialog.textContent).toContain("Noah Bennett");
    expect(dialog.textContent).toContain("Sorting 38 new tickets");
    expect(dialog.textContent).toContain("Noah Bennett – Refund 200 tickets?");
    expect(dialog.textContent).toContain("Uses");
  });

  it("announces a new escalation in the live region", async () => {
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="status"]')).toHaveTextContent("");

    fixture.componentRef.setInput("escalations", [
      { id: "e2", from: "triage", label: "Ship the refund?" },
    ]);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('[role="status"]')).toHaveTextContent(
        "Triage asks Noah Bennett: Ship the refund?",
      );
    });
  });

  it("turns an agent with a pending request to waiting", () => {
    const fixture = create({
      escalations: [{ id: "e1", from: "refunds", label: "Refund this order?" }],
    });
    const root = fixture.nativeElement as HTMLElement;
    const refunds = card(root, "Refunds");
    expect(refunds.getAttribute("aria-label")).toContain("Waiting");
    expect(root.querySelector(".ui-aocc__status[data-status='waiting']")).not.toBeNull();
    expect(root.querySelector(".ui-aocc__badge")?.textContent).toBe("1 waiting");
    expect(root.textContent).toContain("1/2 working");
  });

  it("shows waiting requests with a badge and an empty chart without nodes", () => {
    const fixture = create({
      nodes: [
        { id: "refunds", kind: "agent", name: "Refunds", model: "Sonnet 4.5", status: "waiting" },
      ],
    });
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".ui-aocc__badge")?.textContent).toBe("1 waiting");
    expect(root.textContent).toContain("0/1 working");

    fixture.componentRef.setInput("nodes", []);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("No one here yet");
  });
});

function text(root: HTMLElement, value: string): boolean {
  return root.textContent?.includes(value) ?? false;
}

function button(root: HTMLElement, value: string): HTMLButtonElement {
  const match = [...root.querySelectorAll<HTMLButtonElement>("button")].find(
    (el) => el.textContent?.trim() === value,
  );
  if (!match) throw new Error(`No button ${value}`);
  return match;
}
