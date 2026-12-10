import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { DatePicker } from "./date-picker";
import { DatePickerContent, DatePickerTrigger } from "@ui-sdk/solid/date-picker";

describe("DatePicker", () => {
  it("renders the root class", () => {
    const { container } = render(() => (
      <DatePicker mode="single" defaultMonth="2026-10" today="2026-10-16" />
    ));
    flush();
    expect(container.querySelector(".ui-date-picker")).not.toBeNull();
  });

  it("opens the calendar from the trigger and selects a date", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => (
      <DatePicker
        mode="single"
        defaultMonth="2026-10"
        today="2026-10-16"
        closeOnSelect
        onValueChange={onValueChange}
      >
        <DatePickerTrigger aria-label="Choose date" />
        <DatePickerContent />
      </DatePicker>
    ));
    flush();
    await user.click(screen.getByRole("button", { name: "Choose date" }));
    await user.click(screen.getByRole("gridcell", { name: /\b20\b/, hidden: true }));
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("2026-10-20");
  });

  it("drops ui- classes when unstyled", () => {
    render(() => (
      <DatePicker
        mode="single"
        defaultMonth="2026-10"
        today="2026-10-16"
        unstyled
        class="own-picker"
      />
    ));
    flush();
    expect(document.querySelector(".own-picker")?.className).toBe("own-picker");
  });

  it("renders two inputs and the range in range mode", () => {
    render(() => (
      <DatePicker
        mode="range"
        defaultValue={["2026-10-05", "2026-10-12"]}
        defaultMonth="2026-10"
        today="2026-10-16"
      />
    ));
    flush();
    const inputs = document.querySelectorAll("input");
    expect(inputs.length).toBe(2);
    expect((inputs[0] as HTMLInputElement).value).toBe("10/05/2026");
    expect((inputs[1] as HTMLInputElement).value).toBe("10/12/2026");
    expect(document.querySelector(".ui-date-picker")).not.toBeNull();
  });

  it("opens the content when the controlled open prop changes", async () => {
    const [open, setOpen] = createSignal(false);
    render(() => (
      <DatePicker
        mode="single"
        defaultMonth="2026-10"
        today="2026-10-16"
        open={open()}
        onOpenChange={setOpen}
      >
        <DatePickerTrigger aria-label="Choose date" />
        <DatePickerContent />
      </DatePicker>
    ));
    flush();
    expect(screen.queryByRole("gridcell", { hidden: true })).toBeNull();
    setOpen(true);
    flush();
    await new Promise<void>((resolve) => {
      setTimeout(resolve, 0);
    });
    expect(screen.getByRole("gridcell", { name: /\b20\b/, hidden: true })).toBeInTheDocument();
  });
});
