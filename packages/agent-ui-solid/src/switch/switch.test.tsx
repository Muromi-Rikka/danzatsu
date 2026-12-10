import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Switch } from "./switch";

describe("Switch", () => {
  it("renders the ui-sdk switch with the base class, default size and thumb", () => {
    const { container } = render(() => <Switch aria-label="Notifications" />);
    flush();
    const control = screen.getByRole("switch", { name: "Notifications" });
    expect(control.className).toBe("ui-switch");
    expect(control.getAttribute("data-size")).toBe("default");
    expect(control.getAttribute("aria-checked")).toBe("false");
    expect(container.querySelector(".ui-switch__thumb")).not.toBeNull();
  });

  it("keeps the caller's class and renders the small size; unstyled drops all", () => {
    const { unmount } = render(() => <Switch aria-label="Notifications" size="sm" class="own" />);
    flush();
    const control = screen.getByRole("switch");
    expect(control.className).toBe("ui-switch own");
    expect(control.getAttribute("data-size")).toBe("sm");
    unmount();
    render(() => <Switch aria-label="Notifications" unstyled class="own" />);
    flush();
    expect(screen.getByRole("switch").className).toBe("own");
    expect(screen.getByRole("switch").hasAttribute("data-size")).toBe(false);
  });

  it("toggles uncontrolled state and reports onCheckedChange", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(() => (
      <Switch aria-label="Notifications" defaultChecked={false} onCheckedChange={onCheckedChange} />
    ));
    flush();
    const control = screen.getByRole("switch");
    await user.click(control);
    expect(onCheckedChange.mock.calls.at(-1)?.[0]).toBe(true);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("stays on the controlled checked value while reporting the request", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(() => <Switch aria-label="Notifications" checked onCheckedChange={onCheckedChange} />);
    flush();
    const control = screen.getByRole("switch");
    await user.click(control);
    expect(onCheckedChange.mock.calls.at(-1)?.[0]).toBe(false);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("toggles from Space and ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    const { unmount } = render(() => (
      <Switch aria-label="Notifications" onCheckedChange={onCheckedChange} />
    ));
    flush();
    const control = screen.getByRole("switch");
    control.focus();
    await user.keyboard(" ");
    expect(control.getAttribute("aria-checked")).toBe("true");
    expect(onCheckedChange.mock.calls.at(-1)?.[0]).toBe(true);
    onCheckedChange.mockClear();
    unmount();
    render(() => <Switch aria-label="Disabled" disabled onCheckedChange={onCheckedChange} />);
    flush();
    await user.click(screen.getByRole("switch", { name: "Disabled" }));
    expect(onCheckedChange).not.toHaveBeenCalled();
  });

  it("updates the DOM when a prop changes after render", () => {
    const [size, setSize] = createSignal<"default" | "sm">("default");
    render(() => <Switch aria-label="Reactive" size={size()} />);
    flush();
    const control = screen.getByRole("switch");
    expect(control.getAttribute("data-size")).toBe("default");
    setSize("sm");
    flush();
    expect(control.getAttribute("data-size")).toBe("sm");
    expect(control.className).toBe("ui-switch");
  });
});
