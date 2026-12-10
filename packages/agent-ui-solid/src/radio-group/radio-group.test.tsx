import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { RadioGroup, RadioGroupItem } from "./radio-group";

describe("RadioGroup", () => {
  it("renders a radiogroup with item classes and the default checked item", () => {
    const { container } = render(() => (
      <RadioGroup defaultValue="one" aria-label="Plan">
        <RadioGroupItem value="one" aria-label="One" />
        <RadioGroupItem value="two" aria-label="Two" />
      </RadioGroup>
    ));
    flush();
    expect(screen.getByRole("radiogroup", { name: "Plan" }).className).toBe("ui-radio-group");
    const items = screen.getAllByRole("radio");
    expect(items[0]!.className).toBe("ui-radio-group__item");
    expect(items[0]!.getAttribute("aria-checked")).toBe("true");
    expect(items[1]!.getAttribute("aria-checked")).toBe("false");
    expect(container.querySelectorAll(".ui-radio-group__indicator")).toHaveLength(1);
  });

  it("keeps caller classes; unstyled drops every ui- class", () => {
    const { unmount } = render(() => (
      <RadioGroup aria-label="Plan" class="own" unstyled>
        <RadioGroupItem value="one" aria-label="One" class="item" unstyled />
      </RadioGroup>
    ));
    flush();
    expect(screen.getByRole("radiogroup").className).toBe("own");
    unmount();
    render(() => (
      <RadioGroup aria-label="Plan" class="own">
        <RadioGroupItem value="one" aria-label="One" class="item" />
      </RadioGroup>
    ));
    flush();
    expect(screen.getByRole("radiogroup").className).toBe("ui-radio-group own");
    expect(screen.getByRole("radio").className).toBe("ui-radio-group__item item");
  });

  it("selects uncontrolled items and reports onValueChange", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => (
      <RadioGroup defaultValue="one" onValueChange={onValueChange} aria-label="Plan">
        <RadioGroupItem value="one" aria-label="One" />
        <RadioGroupItem value="two" aria-label="Two" />
      </RadioGroup>
    ));
    flush();
    const two = screen.getByRole("radio", { name: "Two" });
    await user.click(two);
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(two.getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("radio", { name: "One" }).getAttribute("aria-checked")).toBe("false");
  });

  it("keeps the controlled value while reporting the requested one", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => (
      <RadioGroup value="one" onValueChange={onValueChange} aria-label="Plan">
        <RadioGroupItem value="one" aria-label="One" />
        <RadioGroupItem value="two" aria-label="Two" />
      </RadioGroup>
    ));
    flush();
    await user.click(screen.getByRole("radio", { name: "Two" }));
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls[0]![0]).toBe("two");
    expect(screen.getByRole("radio", { name: "One" }).getAttribute("aria-checked")).toBe("true");
  });

  it("moves the selection with the arrow keys", async () => {
    const user = userEvent.setup();
    render(() => (
      <RadioGroup defaultValue="one" aria-label="Plan">
        <RadioGroupItem value="one" aria-label="One" />
        <RadioGroupItem value="two" aria-label="Two" />
      </RadioGroup>
    ));
    flush();
    const one = screen.getByRole("radio", { name: "One" });
    one.focus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("radio", { name: "Two" }).getAttribute("aria-checked")).toBe("true");
  });

  it("ignores selection while disabled", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => (
      <RadioGroup disabled onValueChange={onValueChange} aria-label="Plan">
        <RadioGroupItem value="one" aria-label="One" />
        <RadioGroupItem value="two" aria-label="Two" />
      </RadioGroup>
    ));
    flush();
    await user.click(screen.getByRole("radio", { name: "Two" }));
    expect(onValueChange).not.toHaveBeenCalled();
    expect(screen.getByRole("radiogroup").hasAttribute("data-disabled")).toBe(true);
  });
});
