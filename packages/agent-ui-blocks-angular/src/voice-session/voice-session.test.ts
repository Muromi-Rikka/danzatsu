import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  VoiceSession,
  type VoiceLatencyPart,
  type VoiceSessionProps,
  type VoiceSettingsSection,
  type VoiceTurn,
} from "./voice-session";

const parts: VoiceLatencyPart[] = [
  { id: "endpoint", label: "Endpoint", ms: 175 },
  { id: "model", label: "Model", ms: 220 },
  { id: "voice", label: "Voice", ms: 115 },
];

const turns: VoiceTurn[] = [
  { id: "t1", speaker: "agent", text: "Billing, this is Atlas.", responseMs: 630 },
  { id: "t2", speaker: "person", text: "My card was charged twice." },
  {
    id: "t3",
    speaker: "agent",
    text: "I can see both charges.",
    responseMs: 625,
    latency: parts,
  },
];

const settings: VoiceSettingsSection[] = [
  {
    title: "Call",
    items: [
      { id: "transcript", label: "Show transcript", checked: true },
      { id: "noise", label: "Noise reduction", checked: false },
    ],
  },
  {
    items: [{ id: "copy", label: "Copy transcript" }],
  },
];

function mount(overrides: Partial<VoiceSessionProps> = {}): ComponentFixture<VoiceSession> {
  const fixture = TestBed.createComponent(VoiceSession);
  const props: Partial<VoiceSessionProps> = {
    agent: { id: "atlas", name: "Atlas" },
    status: "listening",
    turns,
    ...overrides,
  };
  for (const [name, value] of Object.entries(props)) {
    if (value !== undefined) fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function pick(fixture: ComponentFixture<VoiceSession>, selector: string): HTMLElement {
  const found = fixture.nativeElement.querySelector(selector);
  if (!found) throw new Error(`not found: ${selector}`);
  return found as HTMLElement;
}

function pickAll(fixture: ComponentFixture<VoiceSession>, selector: string): HTMLElement[] {
  return [...fixture.nativeElement.querySelectorAll(selector)] as HTMLElement[];
}

function menuItem(fixture: ComponentFixture<VoiceSession>, name: string): HTMLElement {
  const found = pickAll(fixture, "[role='menuitem'], [role='menuitemcheckbox']").find(
    (node) => node.textContent?.trim() === name,
  );
  if (!found) throw new Error(`menu item not found: ${name}`);
  return found;
}

describe("VoiceSession", () => {
  it("renders the markup and names the call", () => {
    const fixture = mount({ subtitle: "Billing", status: "listening", turns });
    expect(pick(fixture, "section").getAttribute("aria-label")).toBe("Voice call with Atlas");
    expect(pick(fixture, "section").classList.contains("ui-vsnc")).toBe(true);
    expect(fixture.nativeElement.querySelector(".ui-vsnc__body")).not.toBeNull();
    expect(pickAll(fixture, ".ui-vsnc__mark")[0]?.querySelectorAll("i")).toHaveLength(9);
    expect(pickAll(fixture, ".ui-vsnc__turn")[0].textContent).toContain("Turn 1");
    expect(pick(fixture, "[role='status']").textContent?.trim()).toBe("Listening");
    expect(pick(fixture, "[role='status']").getAttribute("data-tone")).toBe("green");
    expect(
      fixture.nativeElement.querySelector(".ui-vsnc__line[data-speaker='person']"),
    ).not.toBeNull();
    expect(pickAll(fixture, ".ui-vsnc__w[data-said='true']").length).toBeGreaterThan(0);
    expect(fixture.nativeElement.querySelector(".ui-vsnc__canvas")).not.toBeNull();
  });

  it("keeps the newest exchange in the transcript and reads it out once", () => {
    const fixture = mount({ personName: "Maya", status: "listening", turns });
    const speakers = pickAll(fixture, ".ui-vsnc__line").map((line) =>
      line.getAttribute("data-speaker"),
    );
    expect(speakers).toEqual(["person", "agent"]);
    expect(pick(fixture, ".ui-vsnc__sr").textContent).toContain("Atlas: I can see both charges.");
  });

  it("shows the words firming up while a turn is being spoken", () => {
    const fixture = mount({
      status: "speaking",
      turns: [{ id: "live", speaker: "person", text: "one two three", spoken: 0 }],
    });
    expect(pickAll(fixture, ".ui-vsnc__w[data-said]")).toHaveLength(0);
  });

  it("pauses and resumes the call", async () => {
    const user = userEvent.setup();
    const onPauseChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onPauseChange.subscribe(onPauseChange);
    const pause = pick(fixture, ".ui-vsnc__actions button:not(.ui-vsnc__btn--main)");
    expect(pause.getAttribute("aria-pressed")).toBe("false");
    await user.click(pause);
    fixture.detectChanges();
    expect(onPauseChange).toHaveBeenLastCalledWith(true);
    const resume = pick(fixture, ".ui-vsnc__actions button:not(.ui-vsnc__btn--main)");
    expect(resume.getAttribute("aria-pressed")).toBe("true");
    expect(pick(fixture, "[role='status']").textContent?.trim()).toBe("Paused");
    await user.click(resume);
    fixture.detectChanges();
    expect(onPauseChange).toHaveBeenLastCalledWith(false);
  });

  it("flags a reply over the budget", () => {
    const fixture = mount({ budgetMs: 600 });
    const badge = pick(fixture, ".ui-vsnc__big-row .ui-vsnc__badge");
    expect(badge.textContent?.trim()).toBe("25 ms over");
    expect(badge.getAttribute("data-tone")).toBe("red");
    expect(pick(fixture, ".ui-vsnc__big b").textContent).toContain("625");
  });

  it("labels the latency bar with its numbers and highlights a part", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const bar = pick(fixture, ".ui-vsnc__bar");
    expect(bar.getAttribute("aria-label")).toContain("625 ms of a 800 ms budget");
    expect(bar.getAttribute("aria-label")).toContain("Endpoint 175 ms");
    expect(bar.classList.contains("ui-vsnc__bar")).toBe(true);
    const legend = pick(fixture, "[aria-label='Endpoint: 175 ms, 28% of the wait']");
    await user.hover(legend);
    fixture.detectChanges();
    expect(legend.hasAttribute("data-hot")).toBe(true);
    expect(pickAll(fixture, ".ui-vsnc__seg[data-dim]")).toHaveLength(2);
    await user.unhover(legend);
    fixture.detectChanges();
    expect(pickAll(fixture, ".ui-vsnc__seg[data-dim]")).toHaveLength(0);
  });

  it("opens the settings menu from the keyboard and returns focus on Esc", async () => {
    const user = userEvent.setup();
    const fixture = mount({ settings });
    const icon = pick(fixture, "button[aria-label='Call settings']");
    icon.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(icon.getAttribute("aria-expanded")).toBe("true");
    const first = menuItem(fixture, "Show transcript");
    expect(first.getAttribute("aria-checked")).toBe("true");
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(menuItem(fixture, "Noise reduction")).toHaveFocus();
    await user.keyboard("{End}");
    expect(menuItem(fixture, "Copy transcript")).toHaveFocus();
    await user.keyboard("{Home}");
    expect(first).toHaveFocus();
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(icon.getAttribute("aria-expanded")).toBe("false");
    expect(icon).toHaveFocus();
  });

  it("toggles a checked item in place and closes on a plain item", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const fixture = mount({
      settings: [
        {
          title: "Call",
          items: [{ id: "noise", label: "Noise reduction", checked: false, onSelect }],
        },
        { items: [{ id: "copy", label: "Copy transcript", onSelect }] },
      ],
    });
    const icon = pick(fixture, "button[aria-label='Call settings']");
    await user.click(icon);
    fixture.detectChanges();
    const item = menuItem(fixture, "Noise reduction");
    await user.click(item);
    fixture.detectChanges();
    expect(item.getAttribute("aria-checked")).toBe("true");
    expect(item.querySelector(".ui-vsnc__menu-check")?.hasAttribute("data-on")).toBe(true);
    expect(icon.getAttribute("aria-expanded")).toBe("true");
    await user.click(menuItem(fixture, "Copy transcript"));
    fixture.detectChanges();
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(icon.getAttribute("aria-expanded")).toBe("false");
  });

  it("marks an interrupted turn and disables barge in once the call ended", () => {
    const fixture = mount({
      status: "ended",
      turns: [{ id: "t", speaker: "agent", text: "Sorry", interrupted: true }],
    });
    expect(pick(fixture, ".ui-vsnc__cut").textContent).toContain("interrupted");
    const barge = [...fixture.nativeElement.querySelectorAll("button")].find(
      (button: HTMLButtonElement) => button.textContent?.trim() === "Barge in",
    ) as HTMLButtonElement;
    expect(barge.disabled).toBe(true);
    expect(pick(fixture, ".ui-vsnc__badge").getAttribute("data-tone")).toBe("red");
  });

  it("measures the pause between the two voices", () => {
    const fixture = mount({ budgetMs: 800 });
    const pause = fixture.nativeElement.querySelector(".ui-vsnc__pause");
    expect(pause).not.toBeNull();
    expect(pause?.hasAttribute("data-slow")).toBe(false);
    const label = pick(fixture, "[aria-label^='Pause 625 ms: Endpoint 175 ms']");
    expect(label.classList.contains("ui-vsnc__pause-label")).toBe(true);
    expect(pickAll(fixture, ".ui-vsnc__part")).toHaveLength(3);
  });

  it("reserves the legend row while nothing is measured", () => {
    const fixture = mount({ status: "connecting", turns: [] });
    expect(pick(fixture, ".ui-vsnc__hint").textContent).toContain("Connecting");
    expect(fixture.nativeElement.querySelector(".ui-vsnc__legend-wait")).not.toBeNull();
    expect(pick(fixture, ".ui-vsnc__bar").getAttribute("data-waiting")).toBe("");
  });
});
