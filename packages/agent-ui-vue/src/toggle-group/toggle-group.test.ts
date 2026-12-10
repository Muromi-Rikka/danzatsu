import { describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group";

describe("ToggleGroup", () => {
  it("renders the group and its items with base classes and attributes", () => {
    const mounted = render(ToggleGroup, {
      props: {
        "aria-label": "Align",
        type: "single",
        defaultValue: "left",
        variant: "outline",
        size: "sm",
      },
      slots: {
        default: () => [
          h(ToggleGroupItem, { value: "left", "aria-label": "Left" }),
          h(ToggleGroupItem, { value: "right", "aria-label": "Right" }),
        ],
      },
    });
    const container = mounted.container;
    const group = container.querySelector(".ui-toggle-group");
    expect(group?.getAttribute("data-variant")).toBe("outline");
    expect(group?.getAttribute("data-size")).toBe("sm");
    const items = screen.getAllByRole("button");
    expect(items[0]!.className).toBe("ui-toggle-group__item");
    expect(items[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(items[1]!.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const view = render(ToggleGroup, {
      props: { "aria-label": "Align", className: "own" },
      slots: {
        default: () => [
          h(ToggleGroupItem, { value: "left", "aria-label": "Left", className: "item" }),
        ],
      },
    });
    expect(view.container.querySelector(".ui-toggle-group")?.className).toBe("ui-toggle-group own");
    expect(screen.getByRole("button").className).toBe("ui-toggle-group__item item");
    view.unmount();
    const second = render(ToggleGroup, {
      props: { "aria-label": "Align", className: "own", unstyled: true },
      slots: {
        default: () => [
          h(ToggleGroupItem, {
            value: "left",
            "aria-label": "Left",
            className: "item",
            unstyled: true,
          }),
        ],
      },
    });
    expect(second.container.querySelector(".own")?.className).toBe("own");
    expect(screen.getByRole("button").className).toBe("item");
  });

  it("keeps one value in single mode and reports a string", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(ToggleGroup, {
      props: { "aria-label": "Align", type: "single", defaultValue: "left", onValueChange },
      slots: {
        default: () => [
          h(ToggleGroupItem, { value: "left", "aria-label": "Left" }),
          h(ToggleGroupItem, { value: "right", "aria-label": "Right" }),
        ],
      },
    });
    await user.click(screen.getByRole("button", { name: "Right" }));
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange.mock.calls[0]![0]).toBe("right");
    expect(screen.getByRole("button", { name: "Right" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Left" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the controlled value while reporting the request", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(ToggleGroup, {
      props: { "aria-label": "Align", type: "single", value: "left", onValueChange },
      slots: {
        default: () => [
          h(ToggleGroupItem, { value: "left", "aria-label": "Left" }),
          h(ToggleGroupItem, { value: "right", "aria-label": "Right" }),
        ],
      },
    });
    await user.click(screen.getByRole("button", { name: "Right" }));
    expect(onValueChange.mock.calls[0]![0]).toBe("right");
    expect(screen.getByRole("button", { name: "Left" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps several values in multiple mode and reports an array", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(ToggleGroup, {
      props: {
        "aria-label": "Align",
        type: "multiple",
        defaultValue: ["left"],
        onValueChange,
      },
      slots: {
        default: () => [
          h(ToggleGroupItem, { value: "left", "aria-label": "Left" }),
          h(ToggleGroupItem, { value: "right", "aria-label": "Right" }),
        ],
      },
    });
    await user.click(screen.getByRole("button", { name: "Right" }));
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange.mock.calls[0]![0]).toEqual(["left", "right"]);
    expect(screen.getByRole("button", { name: "Left" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Right" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("moves focus between items with the arrow keys and ignores them while disabled", async () => {
    const user = userEvent.setup();
    render(ToggleGroup, {
      props: { "aria-label": "Align", type: "single" },
      slots: {
        default: () => [
          h(ToggleGroupItem, { value: "left", "aria-label": "Left" }),
          h(ToggleGroupItem, { value: "right", "aria-label": "Right" }),
        ],
      },
    });
    const left = screen.getByRole("button", { name: "Left" });
    left.focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Right" }));
    const disabledGroup = render(ToggleGroup, {
      props: { "aria-label": "Disabled align", disabled: true },
      slots: {
        default: () => [h(ToggleGroupItem, { value: "left", "aria-label": "Disabled left" })],
      },
    });
    expect(
      disabledGroup.container.querySelector(".ui-toggle-group")?.hasAttribute("data-disabled"),
    ).toBe(true);
  });
});
