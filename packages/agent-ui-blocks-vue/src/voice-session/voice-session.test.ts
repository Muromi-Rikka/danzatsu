import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
import { VoiceSession, type VoiceLatencyPart, type VoiceSettingsSection, type VoiceTurn } from ".";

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
    const mounted = render(VoiceSession, {
      props: {
        agent: { id: "atlas", name: "Atlas" },
        subtitle: "Billing",
        status: "listening",
        turns,
      },
    });
    const container = mounted.container;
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
    const mounted = render(VoiceSession, {
      props: {
        agent: { id: "a", name: "Atlas" },
        personName: "Maya",
        status: "listening",
        turns,
      },
    });
    const container = mounted.container;
    const speakers = [...container.querySelectorAll(".ui-vsnc__line")].map((line) =>
      line.getAttribute("data-speaker"),
    );
    expect(speakers).toEqual(["person", "agent"]);
    expect(container.querySelector(".ui-vsnc__sr")).toHaveTextContent(
      "Atlas: I can see both charges.",
    );
  });

  it("shows the words firming up while a turn is being spoken", () => {
    const mounted = render(VoiceSession, {
      props: {
        agent: { id: "a", name: "A" },
        status: "speaking",
        turns: [{ id: "live", speaker: "person", text: "one two three", spoken: 0 }],
      },
    });
    const container = mounted.container;
    expect(container.querySelectorAll(".ui-vsnc__w[data-said]")).toHaveLength(0);
  });

  it("pauses and resumes the call", async () => {
    const onPauseChange = vi.fn();
    const user = userEvent.setup();
    render(VoiceSession, {
      props: {
        agent: { id: "a", name: "A" },
        status: "listening",
        turns,
        onPauseChange,
      },
    });
    const pause = screen.getByRole("button", { name: "Pause" });
    expect(pause).toHaveAttribute("aria-pressed", "false");
    await user.click(pause);
    await nextTick();
    expect(onPauseChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByRole("button", { name: "Resume" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Paused");
    await user.click(screen.getByRole("button", { name: "Resume" }));
    expect(onPauseChange).toHaveBeenLastCalledWith(false);
  });

  it("flags a reply over the budget", () => {
    const mounted = render(VoiceSession, {
      props: {
        agent: { id: "a", name: "A" },
        status: "listening",
        turns,
        budgetMs: 600,
      },
    });
    const container = mounted.container;
    const badge = container.querySelector(".ui-vsnc__big-row .ui-vsnc__badge");
    expect(badge).toHaveTextContent("25 ms over");
    expect(badge).toHaveAttribute("data-tone", "red");
    expect(container.querySelector(".ui-vsnc__big b")).toHaveTextContent("625");
  });

  it("labels the latency bar with its numbers and highlights a part", async () => {
    const user = userEvent.setup();
    const mounted = render(VoiceSession, {
      props: { agent: { id: "a", name: "A" }, status: "listening", turns },
    });
    const container = mounted.container;
    const bar = screen.getByRole("img", {
      name: /625 ms of a 800 ms budget: Endpoint 175 ms, Model 220 ms, Voice 115 ms/,
    });
    expect(bar).toHaveClass("ui-vsnc__bar");
    const legend = screen.getByLabelText("Endpoint: 175 ms, 28% of the wait");
    await user.hover(legend);
    await nextTick();
    expect(legend).toHaveAttribute("data-hot");
    expect(container.querySelectorAll(".ui-vsnc__seg[data-dim]")).toHaveLength(2);
    await user.unhover(legend);
    await nextTick();
    expect(container.querySelectorAll(".ui-vsnc__seg[data-dim]")).toHaveLength(0);
  });

  it("opens the settings menu from the keyboard and returns focus on Esc", async () => {
    const user = userEvent.setup();
    render(VoiceSession, {
      props: {
        agent: { id: "a", name: "A" },
        status: "listening",
        turns,
        settings,
      },
    });
    const icon = screen.getByRole("button", { name: "Call settings" });
    icon.focus();
    await user.keyboard("{Enter}");
    await nextTick();
    expect(icon).toHaveAttribute("aria-expanded", "true");
    const first = screen.getByRole("menuitemcheckbox", { name: "Show transcript", hidden: true });
    expect(first).toHaveAttribute("aria-checked", "true");
    expect(first).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    const second = screen.getByRole("menuitemcheckbox", { name: "Noise reduction", hidden: true });
    expect(second).toHaveFocus();
    await user.keyboard("{End}");
    expect(screen.getByRole("menuitem", { name: "Copy transcript", hidden: true })).toHaveFocus();
    await user.keyboard("{Home}");
    expect(first).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(icon).toHaveAttribute("aria-expanded", "false");
    expect(icon).toHaveFocus();
  });

  it("toggles a checked item in place and closes on a plain item", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(VoiceSession, {
      props: {
        agent: { id: "a", name: "A" },
        status: "listening",
        turns,
        settings: [
          {
            title: "Call",
            items: [{ id: "noise", label: "Noise reduction", checked: false, onSelect }],
          },
          { items: [{ id: "copy", label: "Copy transcript", onSelect }] },
        ],
      },
    });
    await user.click(screen.getByRole("button", { name: "Call settings" }));
    await nextTick();
    const item = screen.getByRole("menuitemcheckbox", { name: "Noise reduction", hidden: true });
    await user.click(item);
    await nextTick();
    expect(item).toHaveAttribute("aria-checked", "true");
    expect(item.querySelector(".ui-vsnc__menu-check")).toHaveAttribute("data-on");
    expect(screen.getByRole("button", { name: "Call settings" })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await user.click(screen.getByRole("menuitem", { name: "Copy transcript", hidden: true }));
    await nextTick();
    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "Call settings" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("marks an interrupted turn and disables barge in once the call ended", () => {
    const mounted = render(VoiceSession, {
      props: {
        agent: { id: "a", name: "A" },
        status: "ended",
        turns: [{ id: "t", speaker: "agent", text: "Sorry", interrupted: true }],
      },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-vsnc__cut")).toHaveTextContent("interrupted");
    expect(screen.getByRole("button", { name: "Barge in" })).toBeDisabled();
    expect(container.querySelector(".ui-vsnc__badge")).toHaveAttribute("data-tone", "red");
  });

  it("measures the pause between the two voices", () => {
    const mounted = render(VoiceSession, {
      props: {
        agent: { id: "a", name: "A" },
        status: "listening",
        turns,
        budgetMs: 800,
      },
    });
    const container = mounted.container;
    const pause = container.querySelector(".ui-vsnc__pause");
    expect(pause).toBeTruthy();
    expect(pause).not.toHaveAttribute("data-slow");
    expect(screen.getByRole("button", { name: /Pause 625 ms: Endpoint 175 ms/ })).toHaveClass(
      "ui-vsnc__pause-label",
    );
    expect(container.querySelectorAll(".ui-vsnc__part")).toHaveLength(3);
  });

  it("reserves the legend row while nothing is measured", () => {
    const mounted = render(VoiceSession, {
      props: { agent: { id: "a", name: "A" }, status: "connecting", turns: [] },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-vsnc__hint")).toHaveTextContent("Connecting");
    expect(container.querySelector(".ui-vsnc__legend-wait")).toBeTruthy();
    expect(container.querySelector(".ui-vsnc__bar")).toHaveAttribute("data-waiting");
  });
});
