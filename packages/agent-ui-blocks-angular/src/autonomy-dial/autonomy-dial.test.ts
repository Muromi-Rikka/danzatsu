import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { asksFirst, AutonomyDial, type AgentAction } from "./autonomy-dial";

const actions: AgentAction[] = [
  { id: "read", label: "Read files and docs", detail: "Drive · Notion", risk: "safe" },
  { id: "draft", label: "Draft emails", risk: "safe" },
  { id: "send", label: "Send emails", detail: "To customers", risk: "risky" },
  { id: "delete", label: "Delete files", risk: "destructive" },
  { id: "spend", label: "Spend money", detail: "Up to $500", risk: "destructive" },
];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<AutonomyDial> {
  const fixture = TestBed.createComponent(AutonomyDial);
  fixture.componentRef.setInput("actions", actions);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AutonomyDial>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function radios(fixture: ComponentFixture<AutonomyDial>): HTMLButtonElement[] {
  return [...root(fixture).querySelectorAll<HTMLButtonElement>("button[role='radio']")];
}

function radioNamed(fixture: ComponentFixture<AutonomyDial>, name: string): HTMLButtonElement {
  const radio = radios(fixture).find((item) => item.textContent?.trim() === name);
  if (!radio) throw new Error(`no radio named ${name}`);
  return radio;
}

function region(fixture: ComponentFixture<AutonomyDial>, heading: string): HTMLElement {
  const sections = [...root(fixture).querySelectorAll<HTMLElement>("section")];
  const match = sections.find((item) => item.textContent?.includes(heading));
  if (!match) throw new Error(`no region for ${heading}`);
  return match;
}

function countOf(fixture: ComponentFixture<AutonomyDial>, heading: string): HTMLElement {
  const count = region(fixture, heading).querySelector<HTMLElement>(".ui-adlc__count");
  if (!count) throw new Error(`no count in ${heading}`);
  return count;
}

function pinNamed(fixture: ComponentFixture<AutonomyDial>, name: string): HTMLButtonElement | null {
  return root(fixture).querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
}

async function settle(fixture: ComponentFixture<AutonomyDial>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("asksFirst", () => {
  it("always asks for pinned actions, then follows the level", () => {
    const send = actions[2] ?? { id: "send", label: "Send", risk: "risky" };
    expect(asksFirst(send, 2, ["send"])).toBe(true);
    expect(asksFirst(send, 2, [])).toBe(false);
    expect(asksFirst(send, 1, [])).toBe(true);
    expect(asksFirst(send, 0, [])).toBe(true);
    const read = actions[0] ?? { id: "read", label: "Read", risk: "safe" };
    expect(asksFirst(read, 1, [])).toBe(false);
    expect(asksFirst(read, 0, [])).toBe(true);
  });
});

describe("AutonomyDial", () => {
  it("splits the actions by the chosen level", () => {
    const fixture = mount({ title: "Sales agent", defaultLevel: 1 });

    const group = root(fixture).querySelector("[role='radiogroup']");
    expect(group).toHaveClass("ui-adlc__segmented");
    expect(group).toHaveAttribute("aria-label", "Autonomy");
    expect(radioNamed(fixture, "If risky")).toHaveAttribute("aria-checked", "true");
    expect(radioNamed(fixture, "Always ask")).toHaveAttribute("aria-checked", "false");

    const own = region(fixture, "Runs on its own");
    const ask = region(fixture, "Asks you first");
    expect(own.textContent).toContain("Read files and docs");
    expect(own.textContent).toContain("Draft emails");
    expect(ask.textContent).toContain("Send emails");
    expect(ask.textContent).toContain("Spend money");

    expect(countOf(fixture, "Runs on its own")).toHaveTextContent("2");
    expect(countOf(fixture, "Asks you first")).toHaveTextContent("3");
    expect(ask.textContent).toContain("Risky");
    expect(ask.querySelectorAll(".ui-adlc__risk[data-risk='destructive']")).toHaveLength(2);
    expect(own.querySelectorAll(".ui-adlc__risk")).toHaveLength(0);
  });

  it("moves the level with the arrow keys and drags focus along", async () => {
    const user = userEvent.setup();
    const onLevelChange = vi.fn();
    const fixture = mount({ defaultLevel: 1 });
    fixture.componentInstance.onLevelChange.subscribe(onLevelChange);

    await user.click(radioNamed(fixture, "If risky"));
    await user.keyboard("{ArrowRight}");
    await settle(fixture);

    expect(onLevelChange).toHaveBeenCalledWith(2);
    expect(radioNamed(fixture, "Full auto")).toHaveAttribute("aria-checked", "true");
    expect(radioNamed(fixture, "Full auto")).toHaveFocus();
    expect(countOf(fixture, "Runs on its own")).toHaveTextContent("5");

    await user.keyboard("{ArrowDown}");
    await settle(fixture);
    expect(radioNamed(fixture, "Full auto")).toHaveAttribute("aria-checked", "true");

    await user.keyboard("{ArrowLeft}{ArrowUp}");
    await settle(fixture);
    expect(onLevelChange).toHaveBeenLastCalledWith(0);
    expect(radioNamed(fixture, "Always ask")).toHaveAttribute("aria-checked", "true");
    expect(root(fixture).textContent).toContain("Every action waits for you");
  });

  it("moves nothing when the level is already at the end", async () => {
    const user = userEvent.setup();
    const fixture = mount({ defaultLevel: 0 });

    await user.click(radioNamed(fixture, "Always ask"));
    await user.keyboard("{ArrowLeft}");
    await settle(fixture);

    expect(radioNamed(fixture, "Always ask")).toHaveAttribute("aria-checked", "true");
  });

  it("locks an action so it always asks", async () => {
    const user = userEvent.setup();
    const onPinnedChange = vi.fn();
    const fixture = mount({ defaultLevel: 2 });
    fixture.componentInstance.onPinnedChange.subscribe(onPinnedChange);

    const lock = pinNamed(fixture, "Always ask before: Spend money");
    expect(lock).not.toBeNull();
    expect(lock).toHaveAttribute("aria-pressed", "false");

    await user.click(lock!);
    await settle(fixture);

    expect(onPinnedChange).toHaveBeenCalledWith(["spend"]);
    const pressed = pinNamed(fixture, "Spend money: always asks – unlock");
    expect(pressed).toHaveAttribute("aria-pressed", "true");
    expect(region(fixture, "Asks you first").textContent).toContain("Spend money");

    await user.click(pressed!);
    await settle(fixture);
    expect(onPinnedChange).toHaveBeenLastCalledWith([]);
    expect(pinNamed(fixture, "Always ask before: Spend money")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("keeps controlled level and pins from the props", () => {
    const fixture = mount({ level: 0, pinned: ["read"] });
    expect(radioNamed(fixture, "Always ask")).toHaveAttribute("aria-checked", "true");
    expect(pinNamed(fixture, "Read files and docs: always asks – unlock")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("announces the level through a polite sentence", () => {
    const fixture = mount({ defaultLevel: 0 });
    expect(root(fixture).textContent).toContain("Nothing happens without your OK");
    expect(root(fixture).querySelector("[aria-live='polite']")).toHaveTextContent(
      "Always ask: 0 on its own, 5 ask first",
    );
  });

  it("renders the detail line under the label", () => {
    const fixture = mount({ defaultLevel: 1 });
    expect(root(fixture).textContent).toContain("Drive · Notion");
    expect(root(fixture).textContent).toContain("Up to $500");
  });

  it("rolls each count in the direction its group moved", async () => {
    const fixture = mount({ level: 1 });

    fixture.componentRef.setInput("level", 2);
    await settle(fixture);
    const own = region(fixture, "Runs on its own");
    expect(own.querySelector(".ui-adlc__roll")).toHaveAttribute("data-dir", "up");

    fixture.componentRef.setInput("level", 0);
    await settle(fixture);
    expect(own.querySelector(".ui-adlc__roll")).toHaveAttribute("data-dir", "down");
  });

  it("renders and regroups while reduced motion is preferred", async () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn((query: string) => ({
        matches: query.includes("prefers-reduced-motion"),
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      })),
    );
    try {
      const fixture = mount({ level: 1 });
      fixture.componentRef.setInput("level", 2);
      await settle(fixture);
      expect(countOf(fixture, "Runs on its own")).toHaveTextContent("5");
      fixture.destroy();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
