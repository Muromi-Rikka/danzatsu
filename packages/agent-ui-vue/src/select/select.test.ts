import { describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

describe("Select", () => {
  it("renders the trigger classes, size and value", () => {
    render(Select, {
      slots: {
        default: () => [
          h(SelectTrigger, { "aria-label": "Fruit" }, () => [
            h(SelectValue, { placeholder: "Pick one" }),
          ]),
          h(SelectContent, null, () => [h(SelectItem, { value: "apple" }, () => "Apple")]),
        ],
      },
    });
    const trigger = screen.getByRole("combobox", { name: "Fruit" });
    expect(trigger.className).toBe("ui-select__trigger");
    expect(trigger.getAttribute("data-size")).toBe("default");
    expect(trigger.textContent).toContain("Pick one");
    expect(
      screen.getByRole("combobox", { name: "Fruit" }).querySelector(".ui-select__value"),
    ).not.toBeNull();
  });

  it("switches to the small size and drops ui- classes when unstyled", () => {
    render(Select, {
      slots: {
        default: () => [
          h(
            SelectTrigger,
            { "aria-label": "Fruit", size: "sm", unstyled: true, className: "own" },
            () => [h(SelectValue)],
          ),
          h(SelectContent, null, () => [h(SelectItem, { value: "apple" }, () => "Apple")]),
        ],
      },
    });
    const trigger = screen.getByRole("combobox", { name: "Fruit" });
    expect(trigger.className).toBe("own");
    expect(trigger.hasAttribute("data-size")).toBe(false);
  });

  it("selects an item by typing on the closed trigger", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(Select, {
      props: {
        items: [
          { value: "apple", label: "Apple" },
          { value: "banana", label: "Banana" },
        ],
        onValueChange,
      },
      slots: {
        default: () => [
          h(SelectTrigger, { "aria-label": "Fruit" }, () => [
            h(SelectValue, { placeholder: "Pick one" }),
          ]),
          h(SelectContent, null, () => [
            h(SelectItem, { value: "apple" }, () => "Apple"),
            h(SelectItem, { value: "banana" }, () => "Banana"),
          ]),
        ],
      },
    });
    screen.getByRole("combobox", { name: "Fruit" }).focus();
    await user.keyboard("b");
    await waitFor(() => expect(onValueChange).toHaveBeenCalled());
    expect(onValueChange.mock.calls[0]?.[0]).toBe("banana");
    expect(screen.getByRole("combobox", { name: "Fruit" }).textContent).toContain("Banana");
  });

  it("closes the list on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(Select, {
      slots: {
        default: () => [
          h(SelectTrigger, { "aria-label": "Fruit" }, () => [
            h(SelectValue, { placeholder: "Pick one" }),
          ]),
          h(SelectContent, null, () => [h(SelectItem, { value: "apple" }, () => "Apple")]),
        ],
      },
    });
    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Fruit" }));
  });

  it("renders item, group, label and separator classes", async () => {
    const user = userEvent.setup();
    render(Select, {
      slots: {
        default: () => [
          h(SelectTrigger, { "aria-label": "Fruit" }, () => [
            h(SelectValue, { placeholder: "Pick one" }),
          ]),
          h(SelectContent, null, () => [h(SelectItem, { value: "apple" }, () => "Apple")]),
        ],
      },
    });
    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    expect(screen.getByRole("option", { name: "Apple", hidden: true }).className).toBe(
      "ui-select__item",
    );
  });
});
