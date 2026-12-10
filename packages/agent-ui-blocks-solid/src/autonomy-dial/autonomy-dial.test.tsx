import { flush } from "solid-js";
import { render, screen, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderWithProps } from "../test-utils";
import { asksFirst, AutonomyDial, type AgentAction, type AutonomyLevel } from "./autonomy-dial";

const actions: AgentAction[] = [
  { id: "read", label: "Read files and docs", detail: "Drive · Notion", risk: "safe" },
  { id: "draft", label: "Draft emails", risk: "safe" },
  { id: "send", label: "Send emails", detail: "To customers", risk: "risky" },
  { id: "delete", label: "Delete files", risk: "destructive" },
  { id: "spend", label: "Spend money", detail: "Up to $500", risk: "destructive" },
];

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
    render(() => <AutonomyDial title="Sales agent" actions={actions} defaultLevel={1} />);

    expect(screen.getByRole("radiogroup", { name: "Autonomy" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "If risky" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Always ask" })).not.toBeChecked();

    const own = screen.getByRole("region", { name: /Runs on its own/ });
    const ask = screen.getByRole("region", { name: /Asks you first/ });
    expect(within(own).getByText("Read files and docs")).toBeVisible();
    expect(within(own).getByText("Draft emails")).toBeVisible();
    expect(within(ask).getByText("Send emails")).toBeVisible();
    expect(within(ask).getByText("Spend money")).toBeVisible();

    expect(within(own).getByText("2")).toBeVisible();
    expect(within(ask).getByText("3")).toBeVisible();
    expect(within(ask).getByText("Risky")).toBeVisible();
    expect(within(ask).getAllByText("Destructive")).toHaveLength(2);
    expect(within(own).queryByText("Risky")).toBeNull();
  });

  it("moves the level with the arrow keys and drags focus along", async () => {
    const user = userEvent.setup();
    const onLevelChange = vi.fn();
    render(() => <AutonomyDial actions={actions} defaultLevel={1} onLevelChange={onLevelChange} />);

    await user.click(screen.getByRole("radio", { name: "If risky" }));
    await user.keyboard("{ArrowRight}");
    flush();

    expect(onLevelChange).toHaveBeenCalledWith(2);
    expect(screen.getByRole("radio", { name: "Full auto" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Full auto" })).toHaveFocus();
    expect(screen.getByRole("region", { name: /Runs on its own/ })).toHaveTextContent("5");

    await user.keyboard("{ArrowDown}");
    flush();
    expect(screen.getByRole("radio", { name: "Full auto" })).toBeChecked();

    await user.keyboard("{ArrowLeft}{ArrowUp}");
    flush();
    expect(onLevelChange).toHaveBeenLastCalledWith(0);
    expect(screen.getByRole("radio", { name: "Always ask" })).toBeChecked();
    expect(screen.getByText("Every action waits for you")).toBeVisible();
  });

  it("moves nothing when the level is already at the end", async () => {
    const user = userEvent.setup();
    render(() => <AutonomyDial actions={actions} defaultLevel={0} />);

    await user.click(screen.getByRole("radio", { name: "Always ask" }));
    await user.keyboard("{ArrowLeft}");
    flush();

    expect(screen.getByRole("radio", { name: "Always ask" })).toBeChecked();
  });

  it("locks an action so it always asks", async () => {
    const user = userEvent.setup();
    const onPinnedChange = vi.fn();
    render(() => (
      <AutonomyDial actions={actions} defaultLevel={2} onPinnedChange={onPinnedChange} />
    ));

    const lock = screen.getByRole("button", { name: "Always ask before: Spend money" });
    expect(lock).toHaveAttribute("aria-pressed", "false");

    await user.click(lock);
    flush();

    expect(onPinnedChange).toHaveBeenCalledWith(["spend"]);
    const pressed = screen.getByRole("button", { name: "Spend money: always asks – unlock" });
    expect(pressed).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("region", { name: /Asks you first/ })).toHaveTextContent("Spend money");

    await user.click(pressed);
    flush();
    expect(onPinnedChange).toHaveBeenLastCalledWith([]);
    expect(screen.getByRole("button", { name: "Always ask before: Spend money" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("keeps controlled level and pins from the props", () => {
    render(() => <AutonomyDial actions={actions} level={0} pinned={["read"]} />);
    expect(screen.getByRole("radio", { name: "Always ask" })).toBeChecked();
    expect(
      screen.getByRole("button", { name: "Read files and docs: always asks – unlock" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("announces the level through a polite sentence", () => {
    render(() => <AutonomyDial actions={actions} defaultLevel={0} />);
    expect(screen.getByText("Nothing happens without your OK")).toBeVisible();
    expect(screen.getByText("Always ask: 0 on its own, 5 ask first")).toBeVisible();
  });

  it("renders the detail line under the label", () => {
    render(() => <AutonomyDial actions={actions} defaultLevel={1} />);
    expect(screen.getByText("Drive · Notion")).toBeVisible();
    expect(screen.getByText("Up to $500")).toBeVisible();
  });

  it("rolls each count in the direction its group moved", () => {
    const initial: { level: AutonomyLevel } = { level: 1 };
    const { rerender } = renderWithProps(
      (p) => <AutonomyDial actions={actions} level={p().level} />,
      initial,
    );
    rerender({ level: 2 });
    flush();
    const own = screen.getByRole("region", { name: /Runs on its own/ });
    expect(own.querySelector(".ui-adlc__roll")).toHaveAttribute("data-dir", "up");

    rerender({ level: 0 });
    flush();
    expect(own.querySelector(".ui-adlc__roll")).toHaveAttribute("data-dir", "down");
  });

  it("renders and regroups while reduced motion is preferred", () => {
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
      const initial: { level: AutonomyLevel } = { level: 1 };
      const { rerender, unmount } = renderWithProps(
        (p) => <AutonomyDial actions={actions} level={p().level} />,
        initial,
      );
      rerender({ level: 2 });
      flush();
      expect(screen.getByRole("region", { name: /Runs on its own/ })).toHaveTextContent("5");
      unmount();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
