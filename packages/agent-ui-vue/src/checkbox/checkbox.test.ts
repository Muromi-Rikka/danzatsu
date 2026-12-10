import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Checkbox } from "./checkbox";

describe("Checkbox", () => {
  it("renders the ui-sdk checkbox with the base class and its indicator", () => {
    const mounted = render(Checkbox, {
      props: { "aria-label": "Accept", defaultChecked: true },
    });
    const container = mounted.container;
    const control = screen.getByRole("checkbox", { name: "Accept" });
    expect(control.className).toBe("ui-checkbox");
    expect(control.getAttribute("aria-checked")).toBe("true");
    expect(container.querySelector(".ui-checkbox__indicator")).not.toBeNull();
  });

  it("keeps the caller's class and indicator class; unstyled drops both", async () => {
    const view = render(Checkbox, {
      props: {
        "aria-label": "Accept",
        defaultChecked: true,
        className: "own",
        indicatorClassName: "own-indicator",
      },
    });
    expect(screen.getByRole("checkbox").className).toBe("ui-checkbox own");
    expect(view.container.querySelector(".ui-checkbox__indicator")?.className).toBe(
      "ui-checkbox__indicator own-indicator",
    );
    await view.rerender({
      "aria-label": "Accept",
      unstyled: true,
      className: "own",
      indicatorClassName: "own-indicator",
    });
    expect(screen.getByRole("checkbox").className).toBe("own");
    expect(view.container.querySelector(".own-indicator")).not.toBeNull();
  });

  it("toggles uncontrolled state and reports onCheckedChange", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(Checkbox, { props: { "aria-label": "Accept", onCheckedChange } });
    const control = screen.getByRole("checkbox");
    await user.click(control);
    expect(onCheckedChange).toHaveBeenCalledTimes(1);
    expect(onCheckedChange.mock.calls.at(-1)?.[0]).toBe(true);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("stays on the controlled checked value while reporting the request", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(Checkbox, { props: { "aria-label": "Accept", checked: true, onCheckedChange } });
    const control = screen.getByRole("checkbox");
    expect(control.getAttribute("aria-checked")).toBe("true");
    await user.click(control);
    expect(onCheckedChange.mock.calls.at(-1)?.[0]).toBe(false);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("toggles from Space through the ui-sdk keyboard handling", async () => {
    const user = userEvent.setup();
    render(Checkbox, { props: { "aria-label": "Accept" } });
    const control = screen.getByRole("checkbox");
    control.focus();
    await user.keyboard(" ");
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(Checkbox, { props: { "aria-label": "Accept", disabled: true, onCheckedChange } });
    await user.click(screen.getByRole("checkbox"));
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
