import { render, screen, fireEvent, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { renderWithProps } from "../test-utils";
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

function draw(extra: Partial<CollaborationStreamProps> = {}) {
  const result = render(() => (
    <CollaborationStream agents={agents} messages={messages} {...extra} />
  ));
  flush();
  return { ...result, root: result.container.firstElementChild! };
}

describe("CollaborationStream", () => {
  it("labels the log, each message, the tags and the writing state", () => {
    draw();

    expect(screen.getByRole("log", { name: "Agent chat" })).toBeInTheDocument();
    expect(screen.getByLabelText(msgLabels.m0)).toBeInTheDocument();
    expect(screen.getByLabelText(msgLabels.m1)).toBeInTheDocument();
    expect(screen.getByLabelText(msgLabels.m2)).toBeInTheDocument();
    expect(screen.getByLabelText(msgLabels.m3)).toBeInTheDocument();
    expect(screen.getByText("Handoff")).toBeInTheDocument();
    expect(screen.getByText("Needs you")).toBeInTheDocument();
    expect(screen.getByText("Writing…")).toHaveAttribute("data-text", "Writing…");
    expect(screen.getByRole("button", { name: "Everyone" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "Writer" }).querySelector(".ui-crsc__mark"),
    ).not.toBeNull();
  });

  it("filters by agent tab and lists only agents that have spoken", async () => {
    const user = userEvent.setup();
    const { container } = draw();

    expect(screen.queryByRole("button", { name: "Reviewer" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Writer" }));
    flush();
    expect(container.querySelectorAll(".ui-crsc__msg")).toHaveLength(3);
    expect(screen.getByRole("button", { name: "Writer" })).toHaveAttribute("aria-pressed", "true");

    await user.click(screen.getByRole("button", { name: "Writer" }));
    flush();
    expect(container.querySelectorAll(".ui-crsc__msg")).toHaveLength(4);
    expect(screen.getByRole("button", { name: "Everyone" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("walks the agent tabs with the arrow keys", () => {
    draw();
    const toolbar = screen.getByRole("toolbar");
    const everyone = screen.getByRole("button", { name: "Everyone" });
    const you = screen.getByRole("button", { name: "You" });
    const writer = screen.getByRole("button", { name: "Writer" });

    expect(everyone).toHaveAttribute("tabindex", "0");
    everyone.focus();

    fireEvent.keyDown(toolbar, { key: "ArrowRight" });
    flush();
    expect(document.activeElement).toBe(you);
    expect(you).toHaveAttribute("tabindex", "0");
    expect(everyone).toHaveAttribute("aria-pressed", "true");

    fireEvent.keyDown(toolbar, { key: "End" });
    flush();
    expect(document.activeElement).toBe(writer);

    fireEvent.keyDown(toolbar, { key: "Home" });
    flush();
    expect(document.activeElement).toBe(everyone);
  });

  it("keeps one roving stop on the stream and walks it with arrows", () => {
    draw();
    const stream = screen.getByRole("log");
    const first = screen.getByLabelText(msgLabels.m0);
    const second = screen.getByLabelText(msgLabels.m1);
    const last = screen.getByLabelText(msgLabels.m3);

    expect(last).toHaveAttribute("tabindex", "0");
    expect(first).toHaveAttribute("tabindex", "-1");

    first.focus();
    flush();
    fireEvent.keyDown(stream, { key: "ArrowDown" });
    expect(document.activeElement).toBe(second);

    fireEvent.keyDown(stream, { key: "End" });
    expect(document.activeElement).toBe(last);

    fireEvent.keyDown(stream, { key: "Home" });
    expect(document.activeElement).toBe(first);
  });

  it("picks the focused message with Enter and lets it go with Escape", () => {
    const onSelectedChange = vi.fn();
    const { root } = draw({ onSelectedChange });
    const stream = screen.getByRole("log");
    const second = screen.getByLabelText(msgLabels.m1);

    second.focus();
    flush();
    fireEvent.keyDown(stream, { key: "Enter" });
    flush();
    expect(onSelectedChange).toHaveBeenCalledWith("m1");
    expect(second).toHaveAttribute("data-selected");
    expect(root).toHaveAttribute("data-picking");

    fireEvent.keyDown(root, { key: "Escape" });
    flush();
    expect(onSelectedChange).toHaveBeenLastCalledWith(null);
    expect(second).not.toHaveAttribute("data-selected");
    expect(root).not.toHaveAttribute("data-picking");
  });

  it("opens the details card of the picked message and keeps it out of reach otherwise", async () => {
    const user = userEvent.setup();
    const { root } = draw();
    const message = screen.getByLabelText(msgLabels.m2);
    const card = message.querySelector(".ui-crsc__more");

    expect(card).not.toBeNull();
    expect(card).not.toHaveAttribute("data-open");
    expect(card).toHaveAttribute("inert");

    await user.click(message);
    flush();
    expect(message).toHaveAttribute("data-selected");
    expect(card).toHaveAttribute("data-open");
    expect(card).not.toHaveAttribute("inert");
    expect(within(message).getByText("Sections")).toBeInTheDocument();
    expect(within(message).getByText("outline.md")).toBeInTheDocument();

    fireEvent.keyDown(root, { key: "Escape" });
    flush();
    expect(message).not.toHaveAttribute("data-selected");
  });

  it("sends on Enter, keeps Shift+Enter for a newline, and clears the field", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    draw({ onSend });
    const field = screen.getByLabelText("Message the agents");

    await user.type(field, "Ship it");
    flush();
    expect(screen.getByRole("button", { name: "Send" })).toBeEnabled();

    await user.keyboard("{Shift>}{Enter}{/Shift}");
    flush();
    expect(onSend).not.toHaveBeenCalled();

    await user.keyboard("{Enter}");
    flush();
    expect(onSend).toHaveBeenCalledWith({ text: "Ship it", to: ["all"] });
    expect(field).toHaveValue("");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("names an agent from the @ list with the keyboard and sends to them alone", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const { container } = draw({ onSend });
    const field = screen.getByLabelText("Message the agents");

    await user.type(field, "@wri");
    flush();
    expect(field).toHaveAttribute("aria-expanded", "true");
    const list = screen.getByRole("listbox", { name: "Agents" });
    expect(within(list).getAllByRole("option")).toHaveLength(1);
    expect(within(list).getByRole("option")).toHaveAttribute("aria-selected", "true");

    await user.keyboard("{Enter}");
    flush();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(field).toHaveAttribute("aria-expanded", "false");
    expect(container.querySelector(".ui-crsc__for-who")).toHaveTextContent("Writer");

    await user.type(field, "take it");
    await user.click(screen.getByRole("button", { name: "Send" }));
    flush();
    expect(onSend).toHaveBeenCalledWith({ text: "@Writer take it", to: ["writer"] });
  });

  it("closes the @ list with Escape and toggles it from the @ button", async () => {
    const user = userEvent.setup();
    draw({ onSend: vi.fn() });
    const field = screen.getByLabelText("Message the agents");

    await user.click(screen.getByRole("button", { name: "Name an agent" }));
    flush();
    expect(screen.getByRole("listbox", { name: "Agents" })).toBeInTheDocument();

    fireEvent.keyDown(field, { key: "Escape" });
    flush();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Name an agent" }));
    await user.click(screen.getByRole("option", { name: /Lead/ }));
    flush();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Name an agent" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("carries a reply from the picked message into the composer", async () => {
    const user = userEvent.setup();
    const onSend = vi.fn();
    const { container } = draw({ onSend });
    const message = screen.getByLabelText(msgLabels.m2);

    await user.click(message);
    flush();
    await user.click(screen.getByRole("button", { name: "Reply to Writer" }));
    flush();

    const draft = container.querySelector(".ui-crsc__quote--draft");
    expect(draft).not.toBeNull();
    expect(draft).toHaveTextContent("Which tone?");

    await user.type(screen.getByLabelText("Message the agents"), "Plain, one line.");
    await user.keyboard("{Enter}");
    flush();
    expect(onSend).toHaveBeenCalledWith({
      text: "Plain, one line.",
      to: ["writer"],
      replyTo: "m2",
    });
    expect(container.querySelector(".ui-crsc__quote--draft")).toBeNull();
  });

  it("drops a reply with Escape and with the drop button", async () => {
    const user = userEvent.setup();
    const { container, root } = draw({ onSend: vi.fn() });

    await user.click(screen.getByLabelText(msgLabels.m2));
    flush();
    await user.click(screen.getByRole("button", { name: "Reply to Writer" }));
    flush();
    expect(container.querySelector(".ui-crsc__quote--draft")).not.toBeNull();

    fireEvent.keyDown(root, { key: "Escape" });
    flush();
    expect(container.querySelector(".ui-crsc__quote--draft")).toBeNull();
    expect(screen.getByLabelText(msgLabels.m2)).not.toHaveAttribute("data-selected");

    await user.click(screen.getByRole("button", { name: "Reply to Writer" }));
    flush();
    await user.click(screen.getByRole("button", { name: "Don't reply to this message" }));
    flush();
    expect(container.querySelector(".ui-crsc__quote--draft")).toBeNull();
  });

  it("opens an attachment in a modal preview, traps Tab and gives focus back", async () => {
    const user = userEvent.setup();
    draw();
    const chip = screen.getByRole("button", { name: "Open notes.md" });

    await user.click(chip);
    flush();
    const dialog = screen.getByRole("dialog", { name: "notes.md" });
    expect(within(dialog).getByText("Notes")).toBeInTheDocument();
    const close = within(dialog).getByRole("button", { name: "Close preview" });
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(dialog.querySelector(".ui-crsc__window-body"));

    fireEvent.keyDown(document, { key: "Escape" });
    flush();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(chip);
  });

  it("respects controlled selection and focus props", async () => {
    const user = userEvent.setup();
    const onSelectedChange = vi.fn();
    const onFocusAgentChange = vi.fn();
    const { container } = draw({
      selected: "m2",
      focusAgent: "writer",
      onSelectedChange,
      onFocusAgentChange,
    });

    expect(screen.getByRole("button", { name: "Writer" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText(msgLabels.m2)).toHaveAttribute("data-selected");
    expect(container.querySelectorAll(".ui-crsc__msg")).toHaveLength(3);

    await user.click(screen.getByLabelText(msgLabels.m1));
    flush();
    expect(onSelectedChange).toHaveBeenCalledWith("m1");
    expect(screen.getByLabelText(msgLabels.m2)).toHaveAttribute("data-selected");

    await user.click(screen.getByRole("button", { name: "You" }));
    flush();
    expect(onFocusAgentChange).toHaveBeenCalledWith("you");
    expect(screen.getByRole("button", { name: "Writer" })).toHaveAttribute("aria-pressed", "true");
  });

  it("marks messages that arrive after the first render", () => {
    const { rerender, container } = renderWithProps(
      (p) => <CollaborationStream agents={p().agents} messages={p().messages} />,
      { agents, messages },
    );
    flush();
    expect(container.querySelectorAll("[data-fresh]")).toHaveLength(0);

    rerender({
      agents,
      messages: [
        ...messages,
        { id: "m4", from: "lead", to: "you", kind: "share", text: "Draft is up.", at: "12:32" },
      ],
    });
    flush();

    expect(screen.getByLabelText("Lead to You, 12:32: Draft is up.")).toHaveAttribute("data-fresh");
  });

  it("shows the live dot and leaves out the composer when it cannot send", () => {
    const { container } = draw({ live: true });

    expect(container.querySelector(".ui-crsc__pulse")).not.toBeNull();
    expect(screen.queryByLabelText("Message the agents")).not.toBeInTheDocument();
    expect(container.querySelector(".ui-crsc__composer")).toBeNull();
    expect(screen.queryByRole("button", { name: "Reply to Writer" })).not.toBeInTheDocument();
  });

  it("keeps a message's node when the same id is re-sent in fresh objects", () => {
    const { container, rerender } = renderWithProps(
      (p) => <CollaborationStream agents={p().agents} messages={p().messages} />,
      { agents, messages },
    );
    flush();
    const before = container.querySelector('[data-stream-id="m1"]');
    rerender({ agents, messages: messages.map((message) => ({ ...message })) });
    flush();
    expect(container.querySelector('[data-stream-id="m1"]')).toBe(before);
    expect(container.querySelectorAll('[data-stream-id="m1"]')).toHaveLength(1);
  });
});
