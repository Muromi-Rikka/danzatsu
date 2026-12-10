import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AgentWorkbench,
  type WorkbenchFile,
  type WorkbenchStep,
  type WorkbenchTool,
} from "./agent-workbench";

const tools: WorkbenchTool[] = [
  { id: "mail", name: "Mail", scope: "Read & send", last: "Read 3 threads", when: "2h ago" },
  { id: "cal", name: "Calendar", scope: "Read & book", last: "Moved standup", when: "Mon" },
  { id: "drive", name: "Drive", last: "Found the deck" },
  { id: "crm", name: "CRM" },
  { id: "slack", name: "Slack" },
];

const files: WorkbenchFile[] = [
  { id: "brief", name: "brief.md", meta: "48 KB", details: [{ label: "Pages", value: "6" }] },
  { id: "deck", name: "deck.key" },
];

const steps: WorkbenchStep[] = [
  { id: "s1", label: "Read the brief", at: "user" },
  { id: "s2", label: "Read mail", at: "mail" },
  { id: "s3", label: "Move the standup", at: "cal", running: true },
];

function root(fixture: ComponentFixture<AgentWorkbench>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function section(fixture: ComponentFixture<AgentWorkbench>): HTMLElement {
  return root(fixture).querySelector("section") as HTMLElement;
}

function work(fixture: ComponentFixture<AgentWorkbench>): HTMLElement {
  return root(fixture).querySelector('[aria-label="What it does"]') as HTMLElement;
}

function button(fixture: ComponentFixture<AgentWorkbench>, name: string): HTMLButtonElement | null {
  return root(fixture).querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
}

function region(fixture: ComponentFixture<AgentWorkbench>, name: string): HTMLElement | null {
  return (
    [...root(fixture).querySelectorAll<HTMLElement>('[role="region"]')].find(
      (element) => element.getAttribute("aria-label") === name,
    ) ?? null
  );
}

function tags(fixture: ComponentFixture<AgentWorkbench>, text: string): HTMLElement[] {
  return [...root(fixture).querySelectorAll<HTMLElement>(".ui-awbc__tag")].filter(
    (element) => element.textContent?.trim() === text,
  );
}

function draw(extra: Record<string, unknown> = {}): ComponentFixture<AgentWorkbench> {
  const fixture = TestBed.createComponent(AgentWorkbench);
  fixture.componentRef.setInput("user", { name: "Lena", message: "Find the board pack" });
  fixture.componentRef.setInput("agent", { id: "writer", name: "Writer", subtitle: "Drafts" });
  fixture.componentRef.setInput("tools", tools);
  fixture.componentRef.setInput("files", files);
  fixture.componentRef.setInput("steps", steps);
  fixture.componentRef.setInput("reading", "brief");
  for (const [key, value] of Object.entries(extra)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

async function gone(fixture: ComponentFixture<AgentWorkbench>, name: string): Promise<void> {
  await vi.waitFor(
    () => {
      fixture.detectChanges();
      expect(region(fixture, name)).toBeNull();
    },
    { timeout: 1200 },
  );
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("AgentWorkbench", () => {
  it("names the section, keeps a polite work area and says the status in words", () => {
    const fixture = draw({ title: "Writer at work" });
    expect(section(fixture).getAttribute("aria-label")).toBe("Writer at work");
    expect(work(fixture).getAttribute("aria-live")).toBe("polite");
    expect(work(fixture).textContent).toContain("Move the standup");
    expect(root(fixture).textContent).toContain("Working");
  });

  it("keeps three work rows so the card never jumps", () => {
    const fixture = draw();
    expect(work(fixture).children).toHaveLength(3);
  });

  it("says Waiting for a request when there are no steps", () => {
    const fixture = draw({ steps: [] });
    expect(root(fixture).textContent).toContain("Waiting for a request");
    expect(work(fixture).children).toHaveLength(3);
  });

  it("keeps four tool slots, summing the rest in the last one", () => {
    const fixture = draw();
    expect(root(fixture).textContent).toContain("+2 more tools");
    expect(button(fixture, "Drive – details")).not.toBeNull();
    expect(button(fixture, "CRM – details")).toBeNull();
    expect(button(fixture, "Slack – details")).toBeNull();
  });

  it("tags the tool it calls and the tools it used", () => {
    const fixture = draw();
    const call = button(fixture, "Calendar – details")?.parentElement;
    expect(call?.textContent).toContain("Calling");
    const used = button(fixture, "Mail – details")?.parentElement;
    expect(used?.textContent).toContain("Used");
    const ready = button(fixture, "Drive – details")?.parentElement;
    expect(ready?.textContent).toContain("Ready");
  });

  it("lights the file it reads and leaves the rest plain", () => {
    const fixture = draw();
    expect(button(fixture, "brief.md – details")?.hasAttribute("data-on")).toBe(true);
    expect(button(fixture, "deck.key – details")?.hasAttribute("data-on")).toBe(false);
  });

  it("keeps every card closed until its button opens it", () => {
    const fixture = draw();
    expect(button(fixture, "Writer – details")?.getAttribute("aria-expanded")).toBe("false");
    expect(region(fixture, "Writer details")).toBeNull();
  });

  it("opens the agent card and closes it again on its button", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const agent = button(fixture, "Writer – details") as HTMLButtonElement;
    await user.click(agent);
    fixture.detectChanges();
    expect(agent.getAttribute("aria-expanded")).toBe("true");
    expect(region(fixture, "Writer details")).not.toBeNull();
    await user.click(agent);
    fixture.detectChanges();
    expect(agent.getAttribute("aria-expanded")).toBe("false");
    await gone(fixture, "Writer details");
  });

  it("opens a tool card from the keyboard and lists what it did for the request", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const trigger = button(fixture, "Mail – details") as HTMLButtonElement;
    trigger.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    const card = region(fixture, "Mail details");
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(card?.textContent).toContain("Read mail");
    await user.keyboard(" ");
    fixture.detectChanges();
    await gone(fixture, "Mail details");
  });

  it("opens a file card with its facts", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    await user.click(button(fixture, "brief.md – details") as HTMLButtonElement);
    fixture.detectChanges();
    const card = region(fixture, "brief.md details");
    expect(card?.textContent).toContain("Pages");
    expect(card?.textContent).toContain("6");
  });

  it("keeps one info card at a time", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    await user.click(button(fixture, "Writer – details") as HTMLButtonElement);
    fixture.detectChanges();
    await user.click(button(fixture, "Drive – details") as HTMLButtonElement);
    fixture.detectChanges();
    expect(region(fixture, "Writer details")).toBeNull();
    expect(region(fixture, "Drive details")).not.toBeNull();
  });

  it("closes on Escape and puts focus back on the button", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const agent = button(fixture, "Writer – details") as HTMLButtonElement;
    await user.click(agent);
    fixture.detectChanges();
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(agent).toHaveFocus();
    await gone(fixture, "Writer details");
  });

  it("closes when clicking outside", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    await user.click(button(fixture, "Writer – details") as HTMLButtonElement);
    fixture.detectChanges();
    await user.click(document.body);
    fixture.detectChanges();
    await gone(fixture, "Writer details");
  });

  it("says Done and stops calling when finished", () => {
    const fixture = draw({ done: true });
    expect(root(fixture).textContent).toContain("Done");
    expect(root(fixture).textContent).not.toContain("Calling");
    expect(tags(fixture, "Used")).toHaveLength(2);
  });
});
