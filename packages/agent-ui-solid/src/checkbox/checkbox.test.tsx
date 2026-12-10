import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Checkbox } from "./checkbox";

describe("Checkbox", () => {
  it("renders the ui-sdk checkbox with the base class and its indicator", () => {
    const { container } = render(() => <Checkbox aria-label="Accept" defaultChecked />);
    flush();
    const control = screen.getByRole("checkbox", { name: "Accept" });
    expect(control.className).toBe("ui-checkbox");
    expect(control.getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector(".ui-checkbox__indicator")).not.toBeNull();
  });

  it("keeps the caller's class and indicator class; unstyled drops both", () => {
    const { container, unmount } = render(() => (
      <Checkbox aria-label="Accept" defaultChecked class="own" indicatorClassName="own-indicator" />
    ));
    flush();
    expect(screen.getByRole("checkbox").className).toBe("ui-checkbox own");
    expect(container.querySelector(".ui-checkbox__indicator")?.className).toBe(
      "ui-checkbox__indicator own-indicator",
    );
    unmount();
    render(() => (
      <Checkbox
        aria-label="Accept"
        defaultChecked
        unstyled
        class="own"
        indicatorClassName="own-indicator"
      />
    ));
    flush();
    expect(screen.getByRole("checkbox").className).toBe("own");
    expect(document.querySelector(".own-indicator")).not.toBeNull();
  });

  it("toggles uncontrolled state and reports onCheckedChange", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(() => <Checkbox aria-label="Accept" onCheckedChange={onCheckedChange} />);
    flush();
    const control = screen.getByRole("checkbox");
    await user.click(control);
    expect(onCheckedChange).toHaveBeenCalledTimes(1);
    expect(onCheckedChange.mock.calls.at(-1)?.[0]).toBe(true);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("stays on the controlled checked value while reporting the request", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(() => <Checkbox aria-label="Accept" checked onCheckedChange={onCheckedChange} />);
    flush();
    const control = screen.getByRole("checkbox");
    expect(control.getAttribute("aria-checked")).toBe("true");
    await user.click(control);
    expect(onCheckedChange.mock.calls.at(-1)?.[0]).toBe(false);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("toggles from Space through the ui-sdk keyboard handling", async () => {
    const user = userEvent.setup();
    render(() => <Checkbox aria-label="Accept" />);
    flush();
    const control = screen.getByRole("checkbox");
    control.focus();
    await user.keyboard(" ");
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(() => <Checkbox aria-label="Accept" disabled onCheckedChange={onCheckedChange} />);
    flush();
    await user.click(screen.getByRole("checkbox"));
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
