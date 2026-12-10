import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import {
  VoiceSession,
  type VoiceLatencyPart,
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

describe("VoiceSession", () => {
  it("renders the markup and names the call", () => {
    const { container } = render(() => (
      <VoiceSession
        agent={{ id: "atlas", name: "Atlas" }}
        subtitle="Billing"
        status="listening"
        turns={turns}
      />
    ));
    flush();
    expect(screen.getByRole("region", { name: "Voice call with Atlas" })).toHaveClass("ui-vsnc");
    expect(container.querySelector(".ui-vsnc__body")).toBeTruthy();
    expect(container.querySelectorAll(".ui-vsnc__mark")[0]?.querySelectorAll("i")).toHaveLength(9);
    expect(container.querySelectorAll(".ui-vsnc__turn")[0]).toHaveTextContent("Turn 1");
    expect(screen.getByRole("status")).toHaveTextContent("Listening");
    expect(screen.getByRole("status")).toHaveAttribute("data-tone", "green");
    expect(container.querySelector(".ui-vsnc__line[data-speaker='person']")).toBeTruthy();
    expect(container.querySelectorAll(".ui-vsnc__w[data-said='true']").length).toBeGreaterThan(0);
    expect(container.querySelector(".ui-vsnc__canvas")).toBeTruthy();
  });

  it("keeps the newest exchange in the transcript and reads it out once", () => {
    const { container } = render(() => (
      <VoiceSession
        agent={{ id: "a", name: "Atlas" }}
        personName="Maya"
        status="listening"
        turns={turns}
      />
    ));
    flush();
    const speakers = [...container.querySelectorAll(".ui-vsnc__line")].map((line) =>
      line.getAttribute("data-speaker"),
    );
    expect(speakers).toEqual(["person", "agent"]);
    expect(container.querySelector(".ui-vsnc__sr")).toHaveTextContent(
      "Atlas: I can see both charges.",
    );
  });

  it("shows the words firming up while a turn is being spoken", () => {
    const { container } = render(() => (
      <VoiceSession
        agent={{ id: "a", name: "A" }}
        status="speaking"
        turns={[{ id: "live", speaker: "person", text: "one two three", spoken: 0 }]}
      />
    ));
    flush();
    expect(container.querySelectorAll(".ui-vsnc__w[data-said]")).toHaveLength(0);
  });

  it("pauses and resumes the call", async () => {
    const onPauseChange = vi.fn();
    const user = userEvent.setup();
    render(() => (
      <VoiceSession
        agent={{ id: "a", name: "A" }}
        status="listening"
        turns={turns}
        onPauseChange={onPauseChange}
      />
    ));
    flush();
    const pause = screen.getByRole("button", { name: "Pause" });
    expect(pause).toHaveAttribute("aria-pressed", "false");
    await user.click(pause);
    flush();
    expect(onPauseChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("button", { name: "Resume" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Paused");
    await user.click(screen.getByRole("button", { name: "Resume" }));
    flush();
    expect(onPauseChange).toHaveBeenLastCalledWith(false);
  });

  it("flags a reply over the budget", () => {
    const { container } = render(() => (
      <VoiceSession
        agent={{ id: "a", name: "A" }}
        status="listening"
        turns={turns}
        budgetMs={600}
      />
    ));
    flush();
    const badge = container.querySelector(".ui-vsnc__big-row .ui-vsnc__badge");
    expect(badge).toHaveTextContent("25 ms over");
    expect(badge).toHaveAttribute("data-tone", "red");
    expect(container.querySelector(".ui-vsnc__big b")).toHaveTextContent("625");
  });

  it("labels the latency bar with its numbers and highlights a part", async () => {
    const user = userEvent.setup();
    const { container } = render(() => (
      <VoiceSession agent={{ id: "a", name: "A" }} status="listening" turns={turns} />
    ));
    flush();
    const bar = screen.getByRole("img", {
      name: /625 ms of a 800 ms budget: Endpoint 175 ms, Model 220 ms, Voice 115 ms/,
    });
    expect(bar).toHaveClass("ui-vsnc__bar");
    const legend = screen.getByLabelText("Endpoint: 175 ms, 28% of the wait");
    await user.hover(legend);
    flush();
    expect(legend).toHaveAttribute("data-hot");
    expect(container.querySelectorAll(".ui-vsnc__seg[data-dim]")).toHaveLength(2);
    await user.unhover(legend);
    flush();
    expect(container.querySelectorAll(".ui-vsnc__seg[data-dim]")).toHaveLength(0);
  });

  it("opens the settings menu from the keyboard and returns focus on Esc", async () => {
    const user = userEvent.setup();
    render(() => (
      <VoiceSession
        agent={{ id: "a", name: "A" }}
        status="listening"
        turns={turns}
        settings={settings}
      />
    ));
    flush();
    const icon = screen.getByRole("button", { name: "Call settings" });
    icon.focus();
    await user.keyboard("{Enter}");
    flush();
    expect(icon).toHaveAttribute("aria-expanded", "true");
    const first = screen.getByRole("menuitemcheckbox", { name: "Show transcript", hidden: true });
    expect(first).toHaveAttribute("aria-checked", "true");
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    flush();
    const second = screen.getByRole("menuitemcheckbox", { name: "Noise reduction", hidden: true });
    expect(second).toHaveFocus();
    await user.keyboard("{End}");
    flush();
    expect(screen.getByRole("menuitem", { name: "Copy transcript", hidden: true })).toHaveFocus();
    await user.keyboard("{Home}");
    flush();
    expect(first).toHaveFocus();
    await user.keyboard("{Escape}");
    flush();
    expect(icon).toHaveAttribute("aria-expanded", "false");
    expect(icon).toHaveFocus();
  });

  it("toggles a checked item in place and closes on a plain item", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(() => (
      <VoiceSession
        agent={{ id: "a", name: "A" }}
        status="listening"
        turns={turns}
        settings={[
          {
            title: "Call",
            items: [{ id: "noise", label: "Noise reduction", checked: false, onSelect }],
          },
          { items: [{ id: "copy", label: "Copy transcript", onSelect }] },
        ]}
      />
    ));
    flush();
    await user.click(screen.getByRole("button", { name: "Call settings" }));
    flush();
    const item = screen.getByRole("menuitemcheckbox", { name: "Noise reduction", hidden: true });
    await user.click(item);
    flush();
    expect(item).toHaveAttribute("aria-checked", "true");
    expect(item.querySelector(".ui-vsnc__menu-check")).toHaveAttribute("data-on");
    expect(screen.getByRole("button", { name: "Call settings" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await user.click(screen.getByRole("menuitem", { name: "Copy transcript", hidden: true }));
    flush();
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Call settings" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("marks an interrupted turn and disables barge in once the call ended", () => {
    const { container } = render(() => (
      <VoiceSession
        agent={{ id: "a", name: "A" }}
        status="ended"
        turns={[{ id: "t", speaker: "agent", text: "Sorry", interrupted: true }]}
      />
    ));
    flush();
    expect(container.querySelector(".ui-vsnc__cut")).toHaveTextContent("interrupted");
    expect(screen.getByRole("button", { name: "Barge in" })).toBeDisabled();
    expect(container.querySelector(".ui-vsnc__badge")).toHaveAttribute("data-tone", "red");
  });

  it("measures the pause between the two voices", () => {
    const { container } = render(() => (
      <VoiceSession
        agent={{ id: "a", name: "A" }}
        status="listening"
        turns={turns}
        budgetMs={800}
      />
    ));
    flush();
    const pause = container.querySelector(".ui-vsnc__pause");
    expect(pause).toBeTruthy();
    expect(pause).not.toHaveAttribute("data-slow");
    expect(screen.getByRole("button", { name: /Pause 625 ms: Endpoint 175 ms/ })).toHaveClass(
      "ui-vsnc__pause-label",
    );
    expect(container.querySelectorAll(".ui-vsnc__part")).toHaveLength(3);
  });

  it("reserves the legend row while nothing is measured", () => {
    const { container } = render(() => (
      <VoiceSession agent={{ id: "a", name: "A" }} status="connecting" turns={[]} />
    ));
    flush();
    expect(container.querySelector(".ui-vsnc__hint")).toHaveTextContent("Connecting");
    expect(container.querySelector(".ui-vsnc__legend-wait")).toBeTruthy();
    expect(container.querySelector(".ui-vsnc__bar")).toHaveAttribute("data-waiting");
  });
});
