import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Toggle } from "./toggle";

describe("Toggle", () => {
  it("renders the ui-sdk toggle with default variant and size", () => {
    render(() => <Toggle aria-label="Bold" />);
    flush();
    const control = screen.getByRole("button", { name: "Bold" });
    expect(control.className).toBe("ui-toggle");
    expect(control.getAttribute("data-variant")).toBe("default");
    expect(control.getAttribute("data-size")).toBe("default");
    expect(control.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the caller's class and switches variant and size; unstyled drops all", () => {
    const { unmount } = render(() => (
      <Toggle aria-label="Bold" variant="outline" size="sm" class="own" />
    ));
    flush();
    expect(screen.getByRole("button").className).toBe("ui-toggle own");
    expect(screen.getByRole("button").getAttribute("data-variant")).toBe("outline");
    expect(screen.getByRole("button").getAttribute("data-size")).toBe("sm");
    unmount();
    render(() => <Toggle aria-label="Bold" unstyled class="own" />);
    flush();
    expect(screen.getByRole("button").className).toBe("own");
    expect(screen.getByRole("button").hasAttribute("data-variant")).toBe(false);
    expect(screen.getByRole("button").hasAttribute("data-size")).toBe(false);
  });

  it("toggles uncontrolled state and reports onPressedChange", async () => {
    const user = userEvent.setup();
    const onPressedChange = vi.fn();
    render(() => <Toggle aria-label="Bold" onPressedChange={onPressedChange} />);
    flush();
    await user.click(screen.getByRole("button"));
    expect(onPressedChange.mock.calls.at(-1)?.[0]).toBe(true);
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("true");
  });

  it("stays on the controlled pressed value while reporting the request", async () => {
    const user = userEvent.setup();
    const onPressedChange = vi.fn();
    render(() => <Toggle aria-label="Bold" pressed onPressedChange={onPressedChange} />);
    flush();
    await user.click(screen.getByRole("button"));
    expect(onPressedChange.mock.calls.at(-1)?.[0]).toBe(false);
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("true");
  });

  it("toggles from the keyboard and ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const { unmount } = render(() => <Toggle aria-label="Bold" />);
    flush();
    const control = screen.getByRole("button");
    control.focus();
    await user.keyboard("{Enter}");
    expect(control.getAttribute("aria-pressed")).toBe("true");
    unmount();
    render(() => <Toggle aria-label="Disabled" disabled />);
    flush();
    await user.click(screen.getByRole("button", { name: "Disabled" }));
    expect(screen.getByRole("button", { name: "Disabled" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
  });
});
