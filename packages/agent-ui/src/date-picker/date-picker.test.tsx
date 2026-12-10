import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DatePicker } from "./date-picker";
import { DatePickerContent, DatePickerTrigger } from "@ui-sdk/react/date-picker";

describe("DatePicker", () => {
  it("renders the root class", () => {
    const { container } = render(
      <DatePicker mode="single" defaultMonth="2026-10" today="2026-10-16" />,
    );
    expect(container.querySelector(".ui-date-picker")).not.toBeNull();
  });

  it("opens the calendar from the trigger and selects a date", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <DatePicker
        mode="single"
        defaultMonth="2026-10"
        today="2026-10-16"
        closeOnSelect
        onValueChange={onValueChange}
      >
        <DatePickerTrigger aria-label="Choose date" />
        <DatePickerContent />
      </DatePicker>,
    );
    await user.click(screen.getByRole("button", { name: "Choose date" }));
    await user.click(screen.getByRole("gridcell", { name: /\b20\b/, hidden: true }));
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("2026-10-20");
  });

  it("drops ui- classes when unstyled", () => {
    render(
      <DatePicker
        mode="single"
        defaultMonth="2026-10"
        today="2026-10-16"
        unstyled
        className="own-picker"
      />,
    );
    expect(document.querySelector(".own-picker")?.className).toBe("own-picker");
  });

  it("renders two inputs and the range in range mode", () => {
    const { container } = render(
      <DatePicker
        mode="range"
        defaultValue={["2026-10-05", "2026-10-12"]}
        defaultMonth="2026-10"
        today="2026-10-16"
      />,
    );
    const inputs = container.querySelectorAll<HTMLInputElement>("input");
    expect(inputs.length).toBe(2);
    expect(inputs[0]?.value).toBe("10/05/2026");
    expect(inputs[1]?.value).toBe("10/12/2026");
    expect(container.querySelector(".ui-date-picker")).not.toBeNull();
  });
});
