import { describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Slider, SliderThumb, SliderTrack } from "./slider";

describe("Slider", () => {
  it("renders the accessible slider with track and thumb parts", () => {
    const mounted = render(Slider, {
      props: { defaultValue: 30, "aria-label": "Volume" },
      slots: {
        default: () => [
          h(SliderTrack, null, {
            default: () => [h(SliderThumb, { index: 0, "aria-label": "Volume" })],
          }),
        ],
      },
    });
    const container = mounted.container;
    const thumb = screen.getByRole<HTMLInputElement>("slider", { name: "Volume" });
    expect(thumb.value).toBe("30");
    expect(container.querySelector(".ui-slider")).not.toBeNull();
    expect(container.querySelector(".ui-slider__track")).not.toBeNull();
    expect(container.querySelector(".ui-slider__thumb")).not.toBeNull();
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const view = render(Slider, {
      props: { defaultValue: 30, className: "own" },
      slots: {
        default: () => [
          h(
            SliderTrack,
            { className: "own-track" },
            {
              default: () => [
                h(SliderThumb, { index: 0, "aria-label": "Volume", className: "own-thumb" }),
              ],
            },
          ),
        ],
      },
    });
    expect(view.container.querySelector(".ui-slider")?.className).toBe("ui-slider own");
    expect(view.container.querySelector(".ui-slider__track")?.className).toBe(
      "ui-slider__track own-track",
    );
    expect(view.container.querySelector(".ui-slider__thumb")?.className).toBe(
      "ui-slider__thumb own-thumb",
    );
    view.unmount();
    const second = render(Slider, {
      props: { defaultValue: 30, unstyled: true, className: "own" },
      slots: {
        default: () => [
          h(
            SliderTrack,
            { unstyled: true, className: "own-track" },
            {
              default: () => [
                h(SliderThumb, {
                  index: 0,
                  "aria-label": "Volume",
                  unstyled: true,
                  className: "own-thumb",
                }),
              ],
            },
          ),
        ],
      },
    });
    expect(second.container.querySelector(".own")?.className).toBe("own");
    expect(second.container.querySelector(".own-track")?.className).toBe("own-track");
    expect(second.container.querySelector(".own-thumb")?.className).toBe("own-thumb");
  });

  it("changes uncontrolled value from the keyboard and reports it", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(Slider, {
      props: { defaultValue: 30, onValueChange, "aria-label": "Volume" },
      slots: {
        default: () => [
          h(SliderTrack, null, {
            default: () => [h(SliderThumb, { index: 0, "aria-label": "Volume" })],
          }),
        ],
      },
    });
    const thumb = screen.getByRole<HTMLInputElement>("slider");
    thumb.focus();
    await user.keyboard("{ArrowRight}");
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange.mock.calls[0]![0]).toBe(31);
    expect(thumb.value).toBe("31");
  });

  it("keeps the controlled value while reporting moves", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(Slider, {
      props: { value: 20, onValueChange, "aria-label": "Volume" },
      slots: {
        default: () => [
          h(SliderTrack, null, {
            default: () => [h(SliderThumb, { index: 0, "aria-label": "Volume" })],
          }),
        ],
      },
    });
    const thumb = screen.getByRole<HTMLInputElement>("slider");
    thumb.focus();
    await user.keyboard("{ArrowRight}");
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls[0]![0]).toBe(21);
    expect(thumb.value).toBe("20");
  });

  it("clamps to min and max and ignores keys while disabled", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const view = render(Slider, {
      props: { defaultValue: 100, max: 100, onValueChange, "aria-label": "Volume" },
      slots: {
        default: () => [
          h(SliderTrack, null, {
            default: () => [h(SliderThumb, { index: 0, "aria-label": "Volume" })],
          }),
        ],
      },
    });
    const thumb = screen.getByRole<HTMLInputElement>("slider");
    thumb.focus();
    await user.keyboard("{ArrowRight}");
    expect(onValueChange).not.toHaveBeenCalled();
    await view.rerender({
      defaultValue: 30,
      disabled: true,
      onValueChange,
      "aria-label": "Volume",
    });
    screen.getByRole<HTMLInputElement>("slider").focus();
    await user.keyboard("{ArrowRight}");
    expect(onValueChange).not.toHaveBeenCalled();
  });
});
