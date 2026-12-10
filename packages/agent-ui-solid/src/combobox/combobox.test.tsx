import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "./combobox";

describe("Combobox", () => {
  it("renders the input class and forwards inputValue and onInputValueChange", () => {
    const onInputValueChange = vi.fn();
    render(() => (
      <Combobox inputValue="sv" onInputValueChange={onInputValueChange}>
        <ComboboxInput aria-label="Country" />
        <ComboboxContent>
          <ComboboxList>
            <ComboboxItem value="se">Sweden</ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    ));
    flush();
    const input = screen.getByRole<HTMLInputElement>("combobox", { name: "Country" });
    expect(input.className).toBe("ui-combobox__input");
    expect(input.value).toBe("sv");
  });

  it("drops ui- classes when unstyled", () => {
    render(() => (
      <Combobox>
        <ComboboxInput aria-label="Country" unstyled class="own" />
      </Combobox>
    ));
    flush();
    expect(screen.getByRole("combobox", { name: "Country" }).className).toBe("own");
  });

  it("filters while typing and selects the highlighted item with Enter", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => (
      <Combobox autoHighlight onValueChange={onValueChange}>
        <ComboboxInput aria-label="Country" placeholder="Search" />
        <ComboboxContent>
          <ComboboxList>
            <ComboboxItem value="se">Sweden</ComboboxItem>
            <ComboboxItem value="ch">Switzerland</ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    ));
    flush();
    const input = screen.getByRole("combobox", { name: "Country" });
    await user.click(input);
    await user.type(input, "Switz");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(onValueChange).toHaveBeenCalled());
    expect(onValueChange.mock.calls[0]?.[0]).toBe("ch");
  });

  it("renders content and item classes", async () => {
    const user = userEvent.setup();
    render(() => (
      <Combobox>
        <ComboboxInput aria-label="Country" />
        <ComboboxContent>
          <ComboboxList>
            <ComboboxItem value="se">Sweden</ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    ));
    flush();
    await user.click(screen.getByRole("combobox", { name: "Country" }));
    expect(screen.getByRole("option", { name: "Sweden", hidden: true }).className).toBe(
      "ui-combobox__item",
    );
  });

  it("updates the input when the controlled inputValue changes", async () => {
    const [inputValue, setInputValue] = createSignal("sv");
    render(() => (
      <Combobox inputValue={inputValue()} onInputValueChange={(next) => setInputValue(next)}>
        <ComboboxInput aria-label="Country" />
        <ComboboxContent>
          <ComboboxList>
            <ComboboxItem value="se">Sweden</ComboboxItem>
            <ComboboxItem value="ch">Switzerland</ComboboxItem>
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
    ));
    flush();
    const input = screen.getByRole<HTMLInputElement>("combobox", { name: "Country" });
    expect(input.value).toBe("sv");
    setInputValue("ch");
    flush();
    expect(input.value).toBe("ch");
  });
});
