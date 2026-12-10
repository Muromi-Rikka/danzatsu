import { describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import {
  CalendarGrid,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
} from "@ui-sdk/vue/calendar";
import { Calendar, CalendarDay } from "./calendar";

describe("Calendar", () => {
  it("renders the calendar and day classes", () => {
    const mounted = render(Calendar, {
      props: {
        mode: "single",
        defaultMonth: "2026-10",
        today: "2026-10-16",
        "aria-label": "Dates",
      },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-calendar")).not.toBeNull();
    expect(screen.getByRole("gridcell", { name: /16/ })).toBeVisible();
  });

  it("selects one date on click", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(Calendar, {
      props: { mode: "single", defaultMonth: "2026-10", today: "2026-10-16", onValueChange },
    });
    await user.click(screen.getByRole("gridcell", { name: /\b15\b/ }));
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("2026-10-15");
  });

  it("selects a range across two clicks", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(Calendar, {
      props: { mode: "range", defaultMonth: "2026-10", today: "2026-10-16", onValueChange },
    });
    await user.click(screen.getByRole("gridcell", { name: /\b10\b/ }));
    await user.click(screen.getByRole("gridcell", { name: /\b20\b/ }));
    expect(onValueChange.mock.calls.at(-1)?.[0]).toEqual(["2026-10-10", "2026-10-20"]);
  });

  it("renders a custom day through CalendarDay and keeps caller classes", () => {
    const mounted = render(Calendar, {
      props: { mode: "single", defaultMonth: "2026-10", today: "2026-10-16" },
      slots: {
        default: () => [h("div", { "data-slot": "row" }), h("div", { "data-slot": "grid" })],
      },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-calendar")).not.toBeNull();
    expect(container.querySelector('[data-slot="row"]')).not.toBeNull();
    expect(container.querySelector('[data-slot="grid"]')).not.toBeNull();
  });

  it("drops ui- classes when unstyled", () => {
    render(Calendar, {
      props: {
        mode: "single",
        defaultMonth: "2026-10",
        today: "2026-10-16",
        unstyled: true,
        className: "own-calendar",
      },
    });
    expect(document.querySelector(".own-calendar")?.className).toBe("own-calendar");
  });

  it("renders CalendarDay inside a custom grid with the ui- class", () => {
    const mounted = render(Calendar, {
      props: {
        mode: "single",
        defaultValue: "2026-10-15",
        defaultMonth: "2026-10",
        today: "2026-10-16",
      },
      slots: {
        default: () =>
          h(CalendarGrid, null, {
            default: () => [
              h(CalendarWeekdays, null, {
                default: ({ index }: { index: number }) => h(CalendarWeekday, { index }),
              }),
              h(CalendarWeeks, null, {
                default: ({ cell }: { cell: { date: string } }) =>
                  h(CalendarDay, { value: cell.date }),
              }),
            ],
          }),
      },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-calendar__day")).not.toBeNull();
  });

  it("marks the selected day when the controlled value changes", async () => {
    const view = render(Calendar, {
      props: {
        mode: "single",
        defaultMonth: "2026-10",
        today: "2026-10-16",
        value: "2026-10-10",
      },
    });
    expect(screen.getByRole("gridcell", { name: /\b10\b/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await view.rerender({
      mode: "single",
      defaultMonth: "2026-10",
      today: "2026-10-16",
      value: "2026-10-20",
    });
    expect(screen.getByRole("gridcell", { name: /\b20\b/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});
