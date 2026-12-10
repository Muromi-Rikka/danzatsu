import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  CollaborationStream,
  type CollaborationStreamProps,
  type StreamAgent,
  type StreamMessage,
} from "./collaboration-stream";

const agents: StreamAgent[] = [
  { id: "lead", name: "Lead", model: "Opus 5.5" },
  { id: "writer", name: "Writer" },
  { id: "reviewer", name: "Reviewer" },
];

const messages: StreamMessage[] = [
  {
    id: "m0",
    from: "you",
    to: "lead",
    kind: "ask",
    text: "Start with the outline.",
    at: "11:59",
  },
  {
    id: "m1",
    from: "lead",
    to: "writer",
    kind: "handoff",
    text: "Take the outline",
    at: "12:00",
    attachments: [{ label: "notes.md", preview: "# Notes\n\nPlain tone, two lines." }],
  },
  {
    id: "m2",
    from: "writer",
    to: "you",
    kind: "question",
    text: "Which tone?",
    at: "12:30",
    details: {
      facts: [{ label: "Sections", value: "4" }],
      items: [{ label: "outline.md", detail: "12 lines" }],
    },
  },
  {
    id: "m3",
    from: "writer",
    to: "lead",
    kind: "reply",
    replyTo: "m1",
    text: "Outline done",
    at: "12:31",
    typing: true,
  },
];

const msgLabels = {
  m0: "You to Lead, 11:59: Start with the outline.",
  m1: "Lead to Writer, 12:00: Take the outline",
  m2: "Writer to You, 12:30: Which tone?",
  m3: "Writer to Lead, 12:31: writing…",
};

function mount(
  overrides: Partial<CollaborationStreamProps> = {},
): ComponentFixture<CollaborationStream> {
  const fixture = TestBed.createComponent(CollaborationStream);
  const props: Partial<CollaborationStreamProps> = { agents, messages, ...overrides };
  for (const [name, value] of Object.entries(props)) {
    if (value !== undefined) fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function pick(fixture: ComponentFixture<CollaborationStream>, selector: string): HTMLElement {
  const found = fixture.nativeElement.querySelector(selector);
  if (!found) throw new Error(`not found: ${selector}`);
  return found as HTMLElement;
}

function pickAll(fixture: ComponentFixture<CollaborationStream>, selector: string): HTMLElement[] {
  return [...fixture.nativeElement.querySelectorAll(selector)] as HTMLElement[];
}

function tab(fixture: ComponentFixture<CollaborationStream>, name: string): HTMLElement {
  const found = pickAll(fixture, ".ui-crsc__tab").find((node) => node.textContent?.trim() === name);
  if (!found) throw new Error(`tab not found: ${name}`);
  return found;
}

function key(target: EventTarget, name: string, init: KeyboardEventInit = {}): void {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true, ...init }),
  );
}

describe("CollaborationStream", () => {
  it("labels the log, each message, the tags and the writing state", () => {
    const fixture = mount();
    expect(pick(fixture, "[role='log'][aria-label='Agent chat']")).not.toBeNull();
    expect(pick(fixture, `[aria-label="${msgLabels.m0}"]`)).not.toBeNull();
    expect(pick(fixture, `[aria-label="${msgLabels.m1}"]`)).not.toBeNull();
    expect(pick(fixture, `[aria-label="${msgLabels.m2}"]`)).not.toBeNull();
    expect(pick(fixture, `[aria-label="${msgLabels.m3}"]`)).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain("Handoff");
    expect(fixture.nativeElement.textContent).toContain("Needs you");
    expect(pick(fixture, ".ui-crsc__shimmer").getAttribute("data-text")).toBe("Writing…");
    expect(tab(fixture, "Everyone").getAttribute("aria-pressed")).toBe("true");
    expect(tab(fixture, "Writer").querySelector(".ui-crsc__mark")).not.toBeNull();
  });

  it("filters by agent tab and lists only agents that have spoken", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    expect(tab(fixture, "Everyone")).not.toBeNull();
    expect(
      pickAll(fixture, ".ui-crsc__tab").some((node) => node.textContent?.trim() === "Reviewer"),
    ).toBe(false);

    await user.click(tab(fixture, "Writer"));
    fixture.detectChanges();
    expect(pickAll(fixture, ".ui-crsc__msg")).toHaveLength(3);
    expect(tab(fixture, "Writer").getAttribute("aria-pressed")).toBe("true");

    await user.click(tab(fixture, "Writer"));
    fixture.detectChanges();
    expect(pickAll(fixture, ".ui-crsc__msg")).toHaveLength(4);
    expect(tab(fixture, "Everyone").getAttribute("aria-pressed")).toBe("true");
  });

  it("walks the agent tabs with the arrow keys", () => {
    const fixture = mount();
    const toolbar = pick(fixture, "[role='toolbar']");
    const everyone = tab(fixture, "Everyone");
    const writer = tab(fixture, "Writer");
    expect(everyone.getAttribute("tabindex")).toBe("0");
    everyone.focus();

    key(toolbar, "ArrowRight");
    fixture.detectChanges();
    const you = tab(fixture, "You");
    expect(document.activeElement).toBe(you);
    expect(you.getAttribute("tabindex")).toBe("0");
    expect(everyone.getAttribute("aria-pressed")).toBe("true");

    key(toolbar, "End");
    fixture.detectChanges();
    expect(document.activeElement).toBe(writer);

    key(toolbar, "Home");
    fixture.detectChanges();
    expect(document.activeElement).toBe(everyone);
  });

  it("keeps one roving stop on the stream and walks it with arrows", () => {
    const fixture = mount();
    const stream = pick(fixture, "[role='log']");
    const first = pick(fixture, `[aria-label="${msgLabels.m0}"]`);
    const second = pick(fixture, `[aria-label="${msgLabels.m1}"]`);
    const last = pick(fixture, `[aria-label="${msgLabels.m3}"]`);

    expect(last.getAttribute("tabindex")).toBe("0");
    expect(first.getAttribute("tabindex")).toBe("-1");

    first.focus();
    key(stream, "ArrowDown");
    fixture.detectChanges();
    expect(document.activeElement).toBe(second);

    key(stream, "End");
    fixture.detectChanges();
    expect(document.activeElement).toBe(last);

    key(stream, "Home");
    fixture.detectChanges();
    expect(document.activeElement).toBe(first);
  });

  it("picks the focused message with Enter and lets it go with Escape", () => {
    const fixture = mount();
    const onSelectedChange = vi.fn();
    fixture.componentInstance.onSelectedChange.subscribe(onSelectedChange);
    const root = fixture.nativeElement.querySelector(".ui-crsc") as HTMLElement;
    const stream = pick(fixture, "[role='log']");
    const second = pick(fixture, `[aria-label="${msgLabels.m1}"]`);

    second.focus();
    key(stream, "Enter");
    fixture.detectChanges();
    expect(onSelectedChange).toHaveBeenCalledWith("m1");
    expect(second.hasAttribute("data-selected")).toBe(true);
    expect(root.hasAttribute("data-picking")).toBe(true);

    key(root, "Escape");
    fixture.detectChanges();
    expect(onSelectedChange).toHaveBeenLastCalledWith(null);
    expect(second.hasAttribute("data-selected")).toBe(false);
    expect(root.hasAttribute("data-picking")).toBe(false);
  });

  it("opens the details card of the picked message and keeps it out of reach otherwise", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const root = fixture.nativeElement.querySelector(".ui-crsc") as HTMLElement;
    const message = pick(fixture, `[aria-label="${msgLabels.m2}"]`);
    const card = message.querySelector(".ui-crsc__more") as HTMLElement;

    expect(card).not.toBeNull();
    expect(card.hasAttribute("data-open")).toBe(false);
    expect(card.hasAttribute("inert")).toBe(true);

    await user.click(message);
    fixture.detectChanges();
    expect(message.hasAttribute("data-selected")).toBe(true);
    expect(card.hasAttribute("data-open")).toBe(true);
    expect(card.hasAttribute("inert")).toBe(false);
    expect(message.textContent).toContain("Sections");
    expect(message.textContent).toContain("outline.md");

    key(root, "Escape");
    fixture.detectChanges();
    expect(message.hasAttribute("data-selected")).toBe(false);
  });

  it("sends on Enter, keeps Shift+Enter for a newline, and clears the field", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const fixture = mount({ onSend });
    const field = pick(fixture, "textarea[aria-label='Message the agents']") as HTMLTextAreaElement;

    await user.type(field, "Ship it");
    fixture.detectChanges();
    expect(pick(fixture, "button[aria-label='Send']").hasAttribute("disabled")).toBe(false);

    await user.keyboard("{Shift>}{Enter}{/Shift}");
    expect(onSend).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(onSend).toHaveBeenCalledWith({ text: "Ship it", to: ["all"] });
    expect(field.value).toBe("");
    expect(pick(fixture, "button[aria-label='Send']").hasAttribute("disabled")).toBe(true);
  });

  it("names an agent from the @ list with the keyboard and sends to them alone", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const fixture = mount({ onSend });
    const field = pick(fixture, "textarea[aria-label='Message the agents']") as HTMLTextAreaElement;

    await user.type(field, "@wri");
    fixture.detectChanges();
    expect(field.getAttribute("aria-expanded")).toBe("true");
    const list = pick(fixture, "[role='listbox'][aria-label='Agents']");
    const options = [...list.querySelectorAll("[role='option']")];
    expect(options).toHaveLength(1);
    expect(options[0]?.getAttribute("aria-selected")).toBe("true");

    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("[role='listbox']")).toBeNull();
    expect(field.getAttribute("aria-expanded")).toBe("false");
    expect(pick(fixture, ".ui-crsc__for-who").textContent).toContain("Writer");

    await user.type(field, "take it");
    fixture.detectChanges();
    await user.click(pick(fixture, "button[aria-label='Send']"));
    expect(onSend).toHaveBeenCalledWith({ text: "@Writer take it", to: ["writer"] });
  });

  it("closes the @ list with Escape and toggles it from the @ button", async () => {
    const user = userEvent.setup();
    const fixture = mount({ onSend: vi.fn() });
    const field = pick(fixture, "textarea[aria-label='Message the agents']") as HTMLTextAreaElement;

    await user.click(pick(fixture, "button[aria-label='Name an agent']"));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("[role='listbox']")).not.toBeNull();

    key(field, "Escape");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("[role='listbox']")).toBeNull();

    await user.click(pick(fixture, "button[aria-label='Name an agent']"));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("[role='listbox']")).not.toBeNull();
    const lead = pickAll(fixture, "[role='option']").find((node) =>
      node.textContent?.includes("Lead"),
    );
    if (!lead) throw new Error("Lead option missing");
    await user.click(lead);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("[role='listbox']")).toBeNull();
    expect(pick(fixture, "button[aria-label='Name an agent']").getAttribute("aria-expanded")).toBe(
      "false",
    );
  });

  it("carries a reply from the picked message into the composer", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const fixture = mount({ onSend });
    const message = pick(fixture, `[aria-label="${msgLabels.m2}"]`);

    await user.click(message);
    fixture.detectChanges();
    await user.click(pick(fixture, "button[aria-label='Reply to Writer']"));
    fixture.detectChanges();
    const draft = pick(fixture, ".ui-crsc__quote--draft");
    expect(draft.textContent).toContain("Which tone?");

    const field = pick(fixture, "textarea[aria-label='Message the agents']");
    await user.type(field, "Plain, one line.");
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(onSend).toHaveBeenCalledWith({
      text: "Plain, one line.",
      to: ["writer"],
      replyTo: "m2",
    });
    expect(fixture.nativeElement.querySelector(".ui-crsc__quote--draft")).toBeNull();
  });

  it("drops a reply with Escape and with the drop button", async () => {
    const user = userEvent.setup();
    const fixture = mount({ onSend: vi.fn() });
    const root = fixture.nativeElement.querySelector(".ui-crsc") as HTMLElement;

    await user.click(pick(fixture, `[aria-label="${msgLabels.m2}"]`));
    fixture.detectChanges();
    await user.click(pick(fixture, "button[aria-label='Reply to Writer']"));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-crsc__quote--draft")).not.toBeNull();

    key(root, "Escape");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-crsc__quote--draft")).toBeNull();
    expect(pick(fixture, `[aria-label="${msgLabels.m2}"]`).hasAttribute("data-selected")).toBe(
      false,
    );

    await user.click(pick(fixture, "button[aria-label='Reply to Writer']"));
    fixture.detectChanges();
    await user.click(pick(fixture, 'button[aria-label="Don\'t reply to this message"]'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-crsc__quote--draft")).toBeNull();
  });

  it("opens an attachment in a modal preview, traps Tab and gives focus back", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const chip = pick(fixture, "button[aria-label='Open notes.md']");

    await user.click(chip);
    fixture.detectChanges();
    fixture.detectChanges();
    const dialog = pick(fixture, "[role='dialog'][aria-label='notes.md']");
    expect(dialog.textContent).toContain("Notes");
    const close = pick(fixture, ".ui-crsc__preview-close");
    expect(document.activeElement).toBe(close);

    key(document, "Tab");
    expect(document.activeElement).toBe(close);
    key(document, "Tab", { shiftKey: true });
    expect(document.activeElement).toBe(dialog.querySelector(".ui-crsc__window-body"));

    key(document, "Escape");
    fixture.detectChanges();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("[role='dialog']")).toBeNull();
    expect(document.activeElement).toBe(chip);
  });

  it("respects controlled selection and focus props", async () => {
    const user = userEvent.setup();
    const fixture = mount({
      selected: "m2",
      focusAgent: "writer",
    });
    const onSelectedChange = vi.fn();
    const onFocusAgentChange = vi.fn();
    fixture.componentInstance.onSelectedChange.subscribe(onSelectedChange);
    fixture.componentInstance.onFocusAgentChange.subscribe(onFocusAgentChange);

    expect(tab(fixture, "Writer").getAttribute("aria-pressed")).toBe("true");
    expect(pick(fixture, `[aria-label="${msgLabels.m2}"]`).hasAttribute("data-selected")).toBe(
      true,
    );
    expect(pickAll(fixture, ".ui-crsc__msg")).toHaveLength(3);

    await user.click(pick(fixture, `[aria-label="${msgLabels.m1}"]`));
    fixture.detectChanges();
    expect(onSelectedChange).toHaveBeenCalledWith("m1");
    expect(pick(fixture, `[aria-label="${msgLabels.m2}"]`).hasAttribute("data-selected")).toBe(
      true,
    );

    await user.click(tab(fixture, "You"));
    fixture.detectChanges();
    expect(onFocusAgentChange).toHaveBeenCalledWith("you");
    expect(tab(fixture, "Writer").getAttribute("aria-pressed")).toBe("true");
  });

  it("marks messages that arrive after the first render", () => {
    const fixture = mount();
    expect(pickAll(fixture, "[data-fresh]")).toHaveLength(0);

    fixture.componentRef.setInput("messages", [
      ...messages,
      { id: "m4", from: "lead", to: "you", kind: "share", text: "Draft is up.", at: "12:32" },
    ]);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(
      pick(fixture, "[aria-label='Lead to You, 12:32: Draft is up.']").hasAttribute("data-fresh"),
    ).toBe(true);
  });

  it("shows the live dot and leaves out the composer when it cannot send", () => {
    const fixture = mount({ live: true });
    expect(fixture.nativeElement.querySelector(".ui-crsc__pulse")).not.toBeNull();
    expect(fixture.nativeElement.querySelector("textarea")).toBeNull();
    expect(fixture.nativeElement.querySelector(".ui-crsc__composer")).toBeNull();
    expect(fixture.nativeElement.querySelector("button[aria-label='Reply to Writer']")).toBeNull();
  });
});
