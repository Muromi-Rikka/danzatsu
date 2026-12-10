import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "./combobox";

describe("Combobox", () => {
  it("renders the input class and forwards inputValue and onInputValueChange", () => {
    const onInputValueChange = vi.fn();
    render(
      <Combobox inputValue="sv" onInputValueChange={onInputValueChange}>
        <ComboboxInput aria-label="Country" />
        <ComboboxContent>
          <ComboboxList>
            <ComboboxItem value="se">Sweden</ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );
    const input = screen.getByRole<HTMLInputElement>("combobox", { name: "Country" });
    expect(input.className).toBe("ui-combobox__input");
    expect(input.value).toBe("sv");
  });

  it("drops ui- classes when unstyled", () => {
    render(
      <Combobox>
        <ComboboxInput aria-label="Country" unstyled className="own" />
      </Combobox>,
    );
    expect(screen.getByRole("combobox", { name: "Country" }).className).toBe("own");
  });

  it("filters while typing and selects the highlighted item with Enter", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Combobox autoHighlight onValueChange={onValueChange}>
        <ComboboxInput aria-label="Country" placeholder="Search" />
        <ComboboxContent>
          <ComboboxList>
            <ComboboxItem value="se">Sweden</ComboboxItem>
            <ComboboxItem value="ch">Switzerland</ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );
    const input = screen.getByRole("combobox", { name: "Country" });
    await user.click(input);
    await user.type(input, "Switz");
    await user.keyboard("{Enter}");
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls[0]?.[0]).toBe("ch");
  });

  it("renders content and item classes", async () => {
    const user = userEvent.setup();
    render(
      <Combobox>
        <ComboboxInput aria-label="Country" />
        <ComboboxContent>
          <ComboboxList>
            <ComboboxItem value="se">Sweden</ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>,
    );
    await user.click(screen.getByRole("combobox", { name: "Country" }));
    expect(screen.getByRole("option", { name: "Sweden", hidden: true }).className).toBe(
      "ui-combobox__item",
    );
  });
});
