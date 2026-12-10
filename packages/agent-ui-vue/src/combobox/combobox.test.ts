import { describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "./combobox";

describe("Combobox", () => {
  it("renders the input class and forwards inputValue and onInputValueChange", () => {
    const onInputValueChange = vi.fn();
    render(Combobox, {
      props: { inputValue: "sv", onInputValueChange },
      slots: {
        default: () => [
          h(ComboboxInput, { "aria-label": "Country" }),
          h(ComboboxContent, null, () => [
            h(ComboboxList, null, () => [h(ComboboxItem, { value: "se" }, () => "Sweden")]),
          ]),
        ],
      },
    });
    const input = screen.getByRole<HTMLInputElement>("combobox", { name: "Country" });
    expect(input.className).toBe("ui-combobox__input");
    expect(input.value).toBe("sv");
  });

  it("drops ui- classes when unstyled", () => {
    render(Combobox, {
      slots: {
        default: () => [
          h(ComboboxInput, { "aria-label": "Country", unstyled: true, className: "own" }),
        ],
      },
    });
    expect(screen.getByRole("combobox", { name: "Country" }).className).toBe("own");
  });

  it("filters while typing and selects the highlighted item with Enter", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(Combobox, {
      props: { autoHighlight: true, onValueChange },
      slots: {
        default: () => [
          h(ComboboxInput, { "aria-label": "Country", placeholder: "Search" }),
          h(ComboboxContent, null, () => [
            h(ComboboxList, null, () => [
              h(ComboboxItem, { value: "se" }, () => "Sweden"),
              h(ComboboxItem, { value: "ch" }, () => "Switzerland"),
            ]),
          ]),
        ],
      },
    });
    const input = screen.getByRole("combobox", { name: "Country" });
    await user.click(input);
    await user.type(input, "Switz");
    await user.keyboard("{Enter}");
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls[0]?.[0]).toBe("ch");
  });

  it("renders content and item classes", async () => {
    const user = userEvent.setup();
    render(Combobox, {
      slots: {
        default: () => [
          h(ComboboxInput, { "aria-label": "Country" }),
          h(ComboboxContent, null, () => [
            h(ComboboxList, null, () => [h(ComboboxItem, { value: "se" }, () => "Sweden")]),
          ]),
        ],
      },
    });
    await user.click(screen.getByRole("combobox", { name: "Country" }));
    expect(screen.getByRole("option", { name: "Sweden", hidden: true }).className).toBe(
      "ui-combobox__item",
    );
  });
});
