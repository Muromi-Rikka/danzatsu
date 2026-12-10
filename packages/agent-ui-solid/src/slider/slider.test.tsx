import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Slider, SliderThumb, SliderTrack } from "./slider";

describe("Slider", () => {
  it("renders the accessible slider with track and thumb parts", () => {
    const { container } = render(() => (
      <Slider defaultValue={30} aria-label="Volume">
        <SliderTrack>
          <SliderThumb index={0} aria-label="Volume" />
        </SliderTrack>
      </Slider>
    ));
    flush();
    const thumb = screen.getByRole<HTMLInputElement>("slider", { name: "Volume" });
    expect(thumb.value).toBe("30");
    expect(container.querySelector(".ui-slider")).not.toBeNull();
    expect(container.querySelector(".ui-slider__track")).not.toBeNull();
    expect(container.querySelector(".ui-slider__thumb")).not.toBeNull();
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const { container, unmount } = render(() => (
      <Slider defaultValue={30} class="own">
        <SliderTrack class="own-track">
          <SliderThumb index={0} aria-label="Volume" class="own-thumb" />
        </SliderTrack>
      </Slider>
    ));
    flush();
    expect(container.querySelector(".ui-slider")?.className).toBe("ui-slider own");
    expect(container.querySelector(".ui-slider__track")?.className).toBe(
      "ui-slider__track own-track",
    );
    expect(container.querySelector(".ui-slider__thumb")?.className).toBe(
      "ui-slider__thumb own-thumb",
    );
    unmount();
    const second = render(() => (
      <Slider defaultValue={30} unstyled class="own">
        <SliderTrack unstyled class="own-track">
          <SliderThumb index={0} aria-label="Volume" unstyled class="own-thumb" />
        </SliderTrack>
      </Slider>
    ));
    flush();
    expect(second.container.querySelector(".own")?.className).toBe("own");
    expect(second.container.querySelector(".own-track")?.className).toBe("own-track");
    expect(second.container.querySelector(".own-thumb")?.className).toBe("own-thumb");
  });

  it("changes uncontrolled value from the keyboard and reports it", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => (
      <Slider defaultValue={30} onValueChange={onValueChange} aria-label="Volume">
        <SliderTrack>
          <SliderThumb index={0} aria-label="Volume" />
        </SliderTrack>
      </Slider>
    ));
    flush();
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
    render(() => (
      <Slider value={20} onValueChange={onValueChange} aria-label="Volume">
        <SliderTrack>
          <SliderThumb index={0} aria-label="Volume" />
        </SliderTrack>
      </Slider>
    ));
    flush();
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
    const { unmount } = render(() => (
      <Slider defaultValue={100} max={100} onValueChange={onValueChange} aria-label="Volume">
        <SliderTrack>
          <SliderThumb index={0} aria-label="Volume" />
        </SliderTrack>
      </Slider>
    ));
    flush();
    const thumb = screen.getByRole<HTMLInputElement>("slider");
    thumb.focus();
    await user.keyboard("{ArrowRight}");
    expect(onValueChange).not.toHaveBeenCalled();
    unmount();
    render(() => (
      <Slider defaultValue={30} disabled onValueChange={onValueChange} aria-label="Volume">
        <SliderTrack>
          <SliderThumb index={0} aria-label="Volume" />
        </SliderTrack>
      </Slider>
    ));
    flush();
    screen.getByRole<HTMLInputElement>("slider").focus();
    await user.keyboard("{ArrowRight}");
    expect(onValueChange).not.toHaveBeenCalled();
  });
});
