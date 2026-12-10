import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Switch } from "./switch";

describe("Switch", () => {
  it("renders the ui-sdk switch with the base class, default size and thumb", () => {
    const mounted = render(Switch, { props: { "aria-label": "Notifications" } });
    const container = mounted.container;
    const control = screen.getByRole("switch", { name: "Notifications" });
    expect(control.className).toBe("ui-switch");
    expect(control.getAttribute("data-size")).toBe("default");
    expect(control.getAttribute("aria-checked")).toBe("false");
    expect(container.querySelector(".ui-switch__thumb")).not.toBeNull();
  });

  it("keeps the caller's class and renders the small size; unstyled drops all", async () => {
    const view = render(Switch, {
      props: { "aria-label": "Notifications", size: "sm", className: "own" },
    });
    const control = screen.getByRole("switch");
    expect(control.className).toBe("ui-switch own");
    expect(control.getAttribute("data-size")).toBe("sm");
    await view.rerender({ "aria-label": "Notifications", unstyled: true, className: "own" });
    expect(screen.getByRole("switch").className).toBe("own");
    expect(screen.getByRole("switch").hasAttribute("data-size")).toBe(false);
  });

  it("toggles uncontrolled state and reports onCheckedChange", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(Switch, {
      props: { "aria-label": "Notifications", defaultChecked: false, onCheckedChange },
    });
    const control = screen.getByRole("switch");
    await user.click(control);
    expect(onCheckedChange.mock.calls.at(-1)?.[0]).toBe(true);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("stays on the controlled checked value while reporting the request", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(Switch, { props: { "aria-label": "Notifications", checked: true, onCheckedChange } });
    const control = screen.getByRole("switch");
    await user.click(control);
    expect(onCheckedChange.mock.calls.at(-1)?.[0]).toBe(false);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("toggles from Space and ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(Switch, { props: { "aria-label": "Notifications", onCheckedChange } });
    const control = screen.getByRole("switch");
    control.focus();
    await user.keyboard(" ");
    expect(control.getAttribute("aria-checked")).toBe("true");
    expect(onCheckedChange.mock.calls.at(-1)?.[0]).toBe(true);
    onCheckedChange.mockClear();
    render(Switch, { props: { "aria-label": "Disabled", disabled: true, onCheckedChange } });
    await user.click(screen.getByRole("switch", { name: "Disabled" }));
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
