import { describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { DatePickerContent, DatePickerTrigger } from "@ui-sdk/vue/date-picker";
import { DatePicker } from "./date-picker";

describe("DatePicker", () => {
  it("renders the root class", () => {
    const mounted = render(DatePicker, {
      props: { mode: "single", defaultMonth: "2026-10", today: "2026-10-16" },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-date-picker")).not.toBeNull();
  });

  it("opens the calendar from the trigger and selects a date", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(DatePicker, {
      props: {
        mode: "single",
        defaultMonth: "2026-10",
        today: "2026-10-16",
        closeOnSelect: true,
        onValueChange,
      },
      slots: {
        default: () => [
          h(DatePickerTrigger, { "aria-label": "Choose date" }),
          h(DatePickerContent),
        ],
      },
    });
    await user.click(screen.getByRole("button", { name: "Choose date" }));
    await user.click(screen.getByRole("gridcell", { name: /\b20\b/, hidden: true }));
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("2026-10-20");
  });

  it("drops ui- classes when unstyled", () => {
    render(DatePicker, {
      props: {
        mode: "single",
        defaultMonth: "2026-10",
        today: "2026-10-16",
        unstyled: true,
        className: "own-picker",
      },
    });
    expect(document.querySelector(".own-picker")?.className).toBe("own-picker");
  });

  it("renders two inputs and the range in range mode", () => {
    const mounted = render(DatePicker, {
      props: {
        mode: "range",
        defaultValue: ["2026-10-05", "2026-10-12"],
        defaultMonth: "2026-10",
        today: "2026-10-16",
      },
    });
    const inputs = mounted.container.querySelectorAll("input");
    expect(inputs.length).toBe(2);
    expect((inputs[0] as HTMLInputElement).value).toBe("10/05/2026");
    expect((inputs[1] as HTMLInputElement).value).toBe("10/12/2026");
    expect(mounted.container.querySelector(".ui-date-picker")).not.toBeNull();
  });
});
