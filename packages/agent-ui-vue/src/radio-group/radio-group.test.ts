import { describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { RadioGroup, RadioGroupItem } from "./radio-group";

describe("RadioGroup", () => {
  it("renders a radiogroup with item classes and the default checked item", () => {
    const mounted = render(RadioGroup, {
      props: { defaultValue: "one", "aria-label": "Plan" },
      slots: {
        default: () => [
          h(RadioGroupItem, { value: "one", "aria-label": "One" }),
          h(RadioGroupItem, { value: "two", "aria-label": "Two" }),
        ],
      },
    });
    const container = mounted.container;
    expect(screen.getByRole("radiogroup", { name: "Plan" }).className).toBe("ui-radio-group");
    const items = screen.getAllByRole("radio");
    expect(items[0]!.className).toBe("ui-radio-group__item");
    expect(items[0]!.getAttribute("aria-checked")).toBe("true");
    expect(items[1]!.getAttribute("aria-checked")).toBe("false");
    expect(container.querySelectorAll(".ui-radio-group__indicator")).toHaveLength(1);
  });

  it("keeps caller classes; unstyled drops every ui- class", () => {
    const view = render(RadioGroup, {
      props: { "aria-label": "Plan", className: "own", unstyled: true },
      slots: {
        default: () => [
          h(RadioGroupItem, {
            value: "one",
            "aria-label": "One",
            className: "item",
            unstyled: true,
          }),
        ],
      },
    });
    expect(screen.getByRole("radiogroup").className).toBe("own");
    view.unmount();
    const second = render(RadioGroup, {
      props: { "aria-label": "Plan", className: "own" },
      slots: {
        default: () => [
          h(RadioGroupItem, { value: "one", "aria-label": "One", className: "item" }),
        ],
      },
    });
    expect(second.container.querySelector(".ui-radio-group")?.className).toBe("ui-radio-group own");
    expect(second.container.querySelector(".ui-radio-group__item")?.className).toBe(
      "ui-radio-group__item item",
    );
  });

  it("selects uncontrolled items and reports onValueChange", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(RadioGroup, {
      props: { defaultValue: "one", onValueChange, "aria-label": "Plan" },
      slots: {
        default: () => [
          h(RadioGroupItem, { value: "one", "aria-label": "One" }),
          h(RadioGroupItem, { value: "two", "aria-label": "Two" }),
        ],
      },
    });
    const two = screen.getByRole("radio", { name: "Two" });
    await user.click(two);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(two.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "One" }).getAttribute("aria-checked")).toBe("false");
  });

  it("keeps the controlled value while reporting the requested one", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(RadioGroup, {
      props: { value: "one", onValueChange, "aria-label": "Plan" },
      slots: {
        default: () => [
          h(RadioGroupItem, { value: "one", "aria-label": "One" }),
          h(RadioGroupItem, { value: "two", "aria-label": "Two" }),
        ],
      },
    });
    await user.click(screen.getByRole("radio", { name: "Two" }));
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls[0]![0]).toBe("two");
    expect(screen.getByRole("radio", { name: "One" }).getAttribute("aria-checked")).toBe("true");
  });

  it("moves the selection with the arrow keys", async () => {
    const user = userEvent.setup();
    render(RadioGroup, {
      props: { defaultValue: "one", "aria-label": "Plan" },
      slots: {
        default: () => [
          h(RadioGroupItem, { value: "one", "aria-label": "One" }),
          h(RadioGroupItem, { value: "two", "aria-label": "Two" }),
        ],
      },
    });
    const one = screen.getByRole("radio", { name: "One" });
    one.focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "Two" }).getAttribute("aria-checked")).toBe("true");
  });

  it("ignores selection while disabled", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(RadioGroup, {
      props: { disabled: true, onValueChange, "aria-label": "Plan" },
      slots: {
        default: () => [
          h(RadioGroupItem, { value: "one", "aria-label": "One" }),
          h(RadioGroupItem, { value: "two", "aria-label": "Two" }),
        ],
      },
    });
    await user.click(screen.getByRole("radio", { name: "Two" }));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("radiogroup").hasAttribute("data-disabled")).toBe(true);
  });
});
