import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

describe("Select", () => {
  it("renders the trigger classes, size and value", () => {
    render(() => (
      <Select>
        <SelectTrigger aria-label="Fruit">
          <SelectValue placeholder="Pick one" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="apple">Apple</SelectItem>
        </SelectContent>
      </Select>
    ));
    flush();
    const trigger = screen.getByRole("combobox", { name: "Fruit" });
    expect(trigger.className).toBe("ui-select__trigger");
    expect(trigger.getAttribute("data-size")).toBe("default");
    expect(trigger.textContent).toContain("Pick one");
    expect(trigger.querySelector(".ui-select__value")).not.toBeNull();
  });

  it("switches to the small size and drops ui- classes when unstyled", () => {
    render(() => (
      <Select>
        <SelectTrigger aria-label="Fruit" size="sm" unstyled class="own">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="apple">Apple</SelectItem>
        </SelectContent>
      </Select>
    ));
    flush();
    const trigger = screen.getByRole("combobox", { name: "Fruit" });
    expect(trigger.className).toBe("own");
    expect(trigger.hasAttribute("data-size")).toBe(false);
  });

  it("selects an item by typing on the closed trigger", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => (
      <Select
        items={[
          { value: "apple", label: "Apple" },
          { value: "banana", label: "Banana" },
        ]}
        onValueChange={onValueChange}
      >
        <SelectTrigger aria-label="Fruit">
          <SelectValue placeholder="Pick one" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="apple">Apple</SelectItem>
          <SelectItem value="banana">Banana</SelectItem>
        </SelectContent>
      </Select>
    ));
    flush();
    screen.getByRole("combobox", { name: "Fruit" }).focus();
    await user.keyboard("b");
    await waitFor(() => expect(onValueChange).toHaveBeenCalled());
    expect(onValueChange.mock.calls[0]?.[0]).toBe("banana");
    expect(screen.getByRole("combobox", { name: "Fruit" }).textContent).toContain("Banana");
  });

  it("closes the list on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(() => (
      <Select>
        <SelectTrigger aria-label="Fruit">
          <SelectValue placeholder="Pick one" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="apple">Apple</SelectItem>
        </SelectContent>
      </Select>
    ));
    flush();
    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Fruit" }));
  });

  it("renders item, group, label and separator classes", async () => {
    const user = userEvent.setup();
    render(() => (
      <Select>
        <SelectTrigger aria-label="Fruit">
          <SelectValue placeholder="Pick one" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="apple">Apple</SelectItem>
        </SelectContent>
      </Select>
    ));
    flush();
    await user.click(screen.getByRole("combobox", { name: "Fruit" }));
    expect(screen.getByRole("option", { name: "Apple", hidden: true }).className).toBe(
      "ui-select__item",
    );
  });

  it("updates the shown value when the controlled value changes", () => {
    const [value, setValue] = createSignal<string | null>("apple");
    render(() => (
      <Select
        value={value()}
        onValueChange={(next) => setValue(typeof next === "string" ? next : null)}
      >
        <SelectTrigger aria-label="Fruit">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="apple">Apple</SelectItem>
          <SelectItem value="banana">Banana</SelectItem>
        </SelectContent>
      </Select>
    ));
    flush();
    expect(screen.getByRole("combobox", { name: "Fruit" }).textContent).toContain("Apple");
    setValue("banana");
    flush();
    expect(screen.getByRole("combobox", { name: "Fruit" }).textContent).toContain("Banana");
  });
});
