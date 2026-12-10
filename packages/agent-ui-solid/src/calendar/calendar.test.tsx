import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import {
  CalendarGrid,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from "@ui-sdk/solid/calendar";
import { Calendar, CalendarDay } from "./calendar";

describe("Calendar", () => {
  it("renders the calendar and day classes", () => {
    const { container } = render(() => (
      <Calendar mode="single" defaultMonth="2026-10" today="2026-10-16" aria-label="Dates" />
    ));
    flush();
    expect(container.querySelector(".ui-calendar")).not.toBeNull();
    expect(screen.getByRole("gridcell", { name: /16/ })).toBeVisible();
  });

  it("selects one date on click", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => (
      <Calendar
        mode="single"
        defaultMonth="2026-10"
        today="2026-10-16"
        onValueChange={onValueChange}
      />
    ));
    flush();
    await user.click(screen.getByRole("gridcell", { name: /\b15\b/ }));
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("2026-10-15");
  });

  it("selects a range across two clicks", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => (
      <Calendar
        mode="range"
        defaultMonth="2026-10"
        today="2026-10-16"
        onValueChange={onValueChange}
      />
    ));
    flush();
    await user.click(screen.getByRole("gridcell", { name: /\b10\b/ }));
    await user.click(screen.getByRole("gridcell", { name: /\b20\b/ }));
    expect(onValueChange.mock.calls.at(-1)?.[0]).toEqual(["2026-10-10", "2026-10-20"]);
  });

  it("renders a custom day through CalendarDay and keeps caller classes", () => {
    const { container } = render(() => (
      <Calendar mode="single" defaultMonth="2026-10" today="2026-10-16">
        <div data-slot="row" />
        <div data-slot="grid" />
      </Calendar>
    ));
    flush();
    expect(container.querySelector(".ui-calendar")).not.toBeNull();
    expect(container.querySelector('[data-slot="row"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="grid"]')).not.toBeNull();
  });

  it("drops ui- classes when unstyled", () => {
    render(() => (
      <Calendar
        mode="single"
        defaultMonth="2026-10"
        today="2026-10-16"
        unstyled
        class="own-calendar"
      />
    ));
    flush();
    expect(document.querySelector(".own-calendar")?.className).toBe("own-calendar");
  });

  it("renders CalendarDay inside a custom grid with the ui- class", () => {
    const { container } = render(() => (
      <Calendar mode="single" defaultValue="2026-10-15" defaultMonth="2026-10" today="2026-10-16">
        <CalendarGrid>
          <CalendarWeekdays>{(index) => <CalendarWeekday index={index} />}</CalendarWeekdays>
          <CalendarWeeks>{(cell) => <CalendarDay value={cell.date} />}</CalendarWeeks>
        </CalendarGrid>
      </Calendar>
    ));
    flush();
    expect(container.querySelector(".ui-calendar__day")).not.toBeNull();
  });

  it("marks the selected day when the controlled value changes", () => {
    const [value, setValue] = createSignal<string | null>("2026-10-10");
    render(() => (
      <Calendar
        mode="single"
        defaultMonth="2026-10"
        today="2026-10-16"
        value={value()}
        onValueChange={(next) => setValue(Array.isArray(next) ? null : next)}
      />
    ));
    flush();
    expect(screen.getByRole("gridcell", { name: /\b10\b/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    setValue("2026-10-20");
    flush();
    expect(screen.getByRole("gridcell", { name: /\b20\b/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});
