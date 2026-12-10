import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { renderWithProps } from "../test-utils";
import { AgentSequence, type SeqMessage, type SeqParticipant } from ".";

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

const card = (container: HTMLElement) => container.querySelector<HTMLElement>(".ui-asqc__card");

describe("AgentSequence", () => {
  it("names every message with who spoke to whom, what and when", () => {
    render(() => <AgentSequence participants={participants} messages={messages} title="Fix it" />);
    expect(screen.getByRole("region", { name: "Fix it" })).toBeDefined();
    expect(
      screen.getByRole("listitem", { name: "You to Lead, Fix the checkout crash, 0:00" }),
    ).toBeDefined();
    expect(
      screen.getByRole("listitem", {
        name: 'Researcher to GitHub, search_code("emptyCart"), 0:05',
      }),
    ).toBeDefined();
    expect(
      screen.getByRole("listitem", { name: "GitHub to Researcher, 3 matches, reply, 0:06" }),
    ).toBeDefined();
  });

  it("counts the messages in the bar and shows the run's time", () => {
    render(() => <AgentSequence participants={participants} messages={messages} />);
    expect(screen.getByText("5 messages")).toBeDefined();
    expect(screen.getAllByText("0:11").length).toBeGreaterThan(0);
  });

  it("walks the messages with the arrow keys and opens one with Enter", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { container } = render(() => (
      <AgentSequence participants={participants} messages={messages} onSelect={onSelect} />
    ));
    screen.getByRole("listitem", { name: /^You to Lead/ }).focus();
    flush();
    await user.keyboard("{ArrowDown}");
    flush();
    expect(screen.getByRole("listitem", { name: /^Lead to Researcher/ })).toHaveFocus();
    await user.keyboard("{End}");
    flush();
    expect(screen.getByRole("listitem", { name: /^Researcher to Lead/ })).toHaveFocus();
    await user.keyboard("{Home}{Enter}");
    flush();
    expect(card(container)?.getAttribute("aria-label")).toBe(
      "You to Lead, Fix the checkout crash, 0:00",
    );
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(messages[0]);
  });

  it("closes the card on Escape and gives focus back to the message", async () => {
    const user = userEvent.setup();
    const { container } = render(() => (
      <AgentSequence participants={participants} messages={messages} />
    ));
    const first = screen.getByRole("listitem", { name: /^You to Lead/ });
    first.focus();
    flush();
    await user.keyboard("{Enter}");
    flush();
    await user.keyboard("{Escape}");
    flush();
    expect(first).toHaveFocus();
    expect(container.querySelector(".ui-asqc__msg[data-open]")).toBeNull();
  });

  it("opens a participant's card from its chip", async () => {
    const user = userEvent.setup();
    const { container } = render(() => (
      <AgentSequence participants={participants} messages={messages} />
    ));
    const chip = screen.getByRole("button", { name: "Researcher" });
    chip.focus();
    flush();
    await user.keyboard("{Enter}");
    flush();
    expect(chip.getAttribute("aria-expanded")).toBe("true");
    expect(card(container)?.getAttribute("aria-label")).toBe("Researcher");
    await user.keyboard("{Escape}");
    flush();
    expect(chip).toHaveFocus();
    expect(chip.getAttribute("aria-expanded")).toBe("false");
  });

  it("shows an empty diagram with a lifeline per participant", () => {
    const { container } = render(() => (
      <AgentSequence participants={participants} messages={[]} title="Fix the checkout crash" />
    ));
    expect(screen.getByText("0 messages")).toBeDefined();
    expect(screen.getByText("No messages yet")).toBeDefined();
    expect(container.querySelectorAll(".ui-asqc__life")).toHaveLength(4);
  });

  it("leaves out messages to or from someone who is not a participant", () => {
    render(() => (
      <AgentSequence
        participants={participants}
        messages={[
          { id: "ok", from: "you", to: "lead", label: "hi" },
          { id: "ghost", from: "you", to: "nobody", label: "lost" },
        ]}
        running={false}
      />
    ));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("1 messages")).toBeDefined();
  });

  it("reads a negative time as 0:00 and keeps a reply to a missing call", () => {
    render(() => (
      <AgentSequence
        participants={participants}
        messages={[
          { id: "neg", from: "you", to: "lead", label: "slow clock", at: -5000 },
          {
            id: "orphan",
            from: "lead",
            to: "you",
            label: "orphan",
            kind: "reply",
            replyTo: "nope",
          },
        ]}
      />
    ));
    expect(screen.getByRole("listitem", { name: /slow clock, 0:00/ })).toBeDefined();
    expect(screen.getByRole("listitem", { name: /orphan/ })).toBeDefined();
  });

  it("ends a working bar once the reply lands and keeps the first one open", () => {
    const { container, rerender } = renderWithProps<{ messages: SeqMessage[] }>(
      (props) => <AgentSequence participants={participants} messages={props().messages} />,
      {
        messages: [
          { id: "c1", from: "you", to: "lead", label: "go" },
          { id: "c2", from: "lead", to: "github", label: "look" },
        ],
      },
    );
    expect(container.querySelectorAll(".ui-asqc__busy[data-open]")).toHaveLength(2);
    rerender({
      messages: [
        { id: "c1", from: "you", to: "lead", label: "go" },
        { id: "c2", from: "lead", to: "github", label: "look" },
        { id: "r2", from: "github", to: "lead", label: "done", kind: "reply", replyTo: "c2" },
      ],
    });
    const open = container.querySelectorAll(".ui-asqc__busy[data-open]");
    expect(open).toHaveLength(1);
  });

  it("boxes messages that share a frame", () => {
    const { container } = render(() => (
      <AgentSequence participants={participants} messages={messages} />
    ));
    const frame = container.querySelector(".ui-asqc__frame");
    expect(frame?.textContent).toBe("par");
  });

  it("hides the time gutter when no message has a time", () => {
    const { container } = render(() => (
      <AgentSequence
        participants={participants}
        messages={[{ id: "a", from: "you", to: "lead", label: "no clock" }]}
      />
    ));
    expect(container.querySelector(".ui-asqc__time")).toBeNull();
    const root = container.querySelector<HTMLElement>(".ui-asqc");
    expect(root?.style.getPropertyValue("--ui-asqc-gw")).toBe("0");
  });

  it("announces the newest message politely", () => {
    const { container, rerender } = renderWithProps<{ messages: SeqMessage[] }>(
      (props) => <AgentSequence participants={participants} messages={props().messages} />,
      { messages },
    );
    const live = container.querySelector(".ui-asqc__sr");
    expect(live?.getAttribute("aria-live")).toBe("polite");
    expect(live?.textContent).toBe("Researcher to Lead: Null total");
    rerender({
      messages: [...messages.slice(0, -1), { ...messages[4]!, label: "Null total fixed" }],
    });
    expect(live?.textContent).toBe("Researcher to Lead: Null total fixed");
  });
});
