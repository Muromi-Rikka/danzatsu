import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AgentSequence, type SeqMessage, type SeqParticipant } from "./agent-sequence";

const participants: SeqParticipant[] = [
  { id: "you", name: "You", kind: "person" },
  { id: "lead", name: "Lead", kind: "agent" },
  { id: "research", name: "Researcher", kind: "agent" },
  { id: "github", name: "GitHub", kind: "tool" },
];

const messages: SeqMessage[] = [
  { id: "m1", from: "you", to: "lead", label: "Fix the checkout crash", at: 0 },
  { id: "m2", from: "lead", to: "research", label: "Find the cause", at: 3000, frame: "par" },
  { id: "m3", from: "research", to: "github", label: 'search_code("emptyCart")', at: 5000 },
  {
    id: "m4",
    from: "github",
    to: "research",
    label: "3 matches",
    kind: "reply",
    replyTo: "m3",
    at: 6000,
  },
  {
    id: "m5",
    from: "research",
    to: "lead",
    label: "Null total",
    kind: "reply",
    replyTo: "m2",
    at: 11000,
  },
];

interface Inputs {
  participants?: SeqParticipant[];
  messages?: SeqMessage[];
  title?: string;
  running?: boolean;
  times?: boolean;
  renderTime?: (ms: number) => string;
}

function mount(inputs: Inputs = {}): ComponentFixture<AgentSequence> {
  const fixture = TestBed.createComponent(AgentSequence);
  fixture.componentRef.setInput("participants", inputs.participants ?? participants);
  fixture.componentRef.setInput("messages", inputs.messages ?? messages);
  if (inputs.title !== undefined) fixture.componentRef.setInput("title", inputs.title);
  if (inputs.running !== undefined) fixture.componentRef.setInput("running", inputs.running);
  if (inputs.times !== undefined) fixture.componentRef.setInput("times", inputs.times);
  if (inputs.renderTime) fixture.componentRef.setInput("renderTime", inputs.renderTime);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<AgentSequence>): HTMLElement {
  return fixture.nativeElement.querySelector(".ui-asqc");
}

function card(fixture: ComponentFixture<AgentSequence>): HTMLElement | null {
  return root(fixture).querySelector<HTMLElement>(".ui-asqc__card");
}

function item(fixture: ComponentFixture<AgentSequence>, name: RegExp | string): HTMLElement {
  return [...root(fixture).querySelectorAll<HTMLElement>(".ui-asqc__msg")].find((node) =>
    (node.getAttribute("aria-label") ?? "").match(name instanceof RegExp ? name : new RegExp(name)),
  )!;
}

function chip(fixture: ComponentFixture<AgentSequence>, name: string): HTMLElement {
  return [...root(fixture).querySelectorAll<HTMLElement>(".ui-asqc__head-chip")].find(
    (node) => node.textContent?.trim() === name,
  )!;
}

describe("AgentSequence", () => {
  it("names every message with who spoke to whom, what and when", () => {
    const fixture = mount({ title: "Fix it" });
    const region = root(fixture);
    expect(region.getAttribute("aria-label")).toBe("Fix it");
    expect(item(fixture, "You to Lead, Fix the checkout crash, 0:00")).not.toBeNull();
    expect(item(fixture, 'Researcher to GitHub, search_code("emptyCart"), 0:05')).not.toBeNull();
    expect(item(fixture, "GitHub to Researcher, 3 matches, reply, 0:06")).not.toBeNull();
  });

  it("counts the messages in the bar and shows the run's time", () => {
    const fixture = mount();
    expect(root(fixture).textContent).toContain("5 messages");
    const times = [...root(fixture).querySelectorAll<HTMLElement>("*")].filter(
      (node) => node.textContent === "0:11",
    );
    expect(times.length).toBeGreaterThan(0);
  });

  it("walks the messages with the arrow keys and opens one with Enter", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onSelect.subscribe(onSelect);
    item(fixture, /^You to Lead/).focus();
    await user.keyboard("{ArrowDown}");
    fixture.detectChanges();
    expect(item(fixture, /^Lead to Researcher/)).toHaveFocus();
    await user.keyboard("{End}");
    fixture.detectChanges();
    expect(item(fixture, /^Researcher to Lead/)).toHaveFocus();
    await user.keyboard("{Home}{Enter}");
    fixture.detectChanges();
    expect(card(fixture)?.getAttribute("aria-label")).toBe(
      "You to Lead, Fix the checkout crash, 0:00",
    );
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(messages[0]);
  });

  it("closes the card on Escape and gives focus back to the message", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const first = item(fixture, /^You to Lead/);
    first.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(first).toHaveFocus();
    expect(root(fixture).querySelector(".ui-asqc__msg[data-open]")).toBeNull();
  });

  it("opens a participant's card from its chip", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const target = chip(fixture, "Researcher");
    target.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(target.getAttribute("aria-expanded")).toBe("true");
    expect(card(fixture)?.getAttribute("aria-label")).toBe("Researcher");
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(target).toHaveFocus();
    expect(target.getAttribute("aria-expanded")).toBe("false");
  });

  it("shows an empty diagram with a lifeline per participant", () => {
    const fixture = mount({ messages: [], title: "Fix the checkout crash" });
    expect(root(fixture).textContent).toContain("0 messages");
    expect(root(fixture).querySelector(".ui-asqc__empty")?.textContent).toBe("No messages yet");
    expect(root(fixture).querySelectorAll(".ui-asqc__life")).toHaveLength(4);
  });

  it("leaves out messages to or from someone who is not a participant", () => {
    const fixture = mount({
      messages: [
        { id: "ok", from: "you", to: "lead", label: "hi" },
        { id: "ghost", from: "you", to: "nobody", label: "lost" },
      ],
      running: false,
    });
    expect(root(fixture).querySelectorAll(".ui-asqc__msg")).toHaveLength(1);
    expect(root(fixture).textContent).toContain("1 messages");
  });

  it("reads a negative time as 0:00 and keeps a reply to a missing call", () => {
    const fixture = mount({
      messages: [
        { id: "neg", from: "you", to: "lead", label: "slow clock", at: -5000 },
        {
          id: "orphan",
          from: "lead",
          to: "you",
          label: "orphan",
          kind: "reply",
          replyTo: "nope",
        },
      ],
    });
    expect(item(fixture, /slow clock, 0:00/)).not.toBeNull();
    expect(item(fixture, /orphan/)).not.toBeNull();
  });

  it("ends a working bar once the reply lands and keeps the first one open", () => {
    const fixture = mount({
      messages: [
        { id: "c1", from: "you", to: "lead", label: "go" },
        { id: "c2", from: "lead", to: "github", label: "look" },
      ],
    });
    expect(root(fixture).querySelectorAll(".ui-asqc__busy[data-open]")).toHaveLength(2);
    fixture.componentRef.setInput("messages", [
      { id: "c1", from: "you", to: "lead", label: "go" },
      { id: "c2", from: "lead", to: "github", label: "look" },
      { id: "r2", from: "github", to: "lead", label: "done", kind: "reply", replyTo: "c2" },
    ]);
    fixture.detectChanges();
    expect(root(fixture).querySelectorAll(".ui-asqc__busy[data-open]")).toHaveLength(1);
  });

  it("boxes messages that share a frame", () => {
    const fixture = mount();
    const frame = root(fixture).querySelector(".ui-asqc__frame");
    expect(frame?.textContent).toBe("par");
  });

  it("hides the time gutter when no message has a time", () => {
    const fixture = mount({
      messages: [{ id: "a", from: "you", to: "lead", label: "no clock" }],
    });
    expect(root(fixture).querySelector(".ui-asqc__time")).toBeNull();
    expect(root(fixture).style.getPropertyValue("--ui-asqc-gw")).toBe("0");
  });

  it("announces the newest message politely", () => {
    const fixture = mount();
    const live = root(fixture).querySelector(".ui-asqc__sr");
    expect(live?.getAttribute("aria-live")).toBe("polite");
    expect(live?.textContent).toBe("Researcher to Lead: Null total");
    fixture.componentRef.setInput("messages", [
      ...messages.slice(0, -1),
      { ...messages[4]!, label: "Null total fixed" },
    ]);
    fixture.detectChanges();
    expect(live?.textContent).toBe("Researcher to Lead: Null total fixed");
  });
});
