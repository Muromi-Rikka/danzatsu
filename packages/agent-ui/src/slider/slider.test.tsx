import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Slider, SliderThumb, SliderTrack } from "./slider";

describe("Slider", () => {
  it("renders the accessible slider with track and thumb parts", () => {
    const { container } = render(
      <Slider defaultValue={30} aria-label="Volume">
        <SliderTrack>
          <SliderThumb index={0} aria-label="Volume" />
        </SliderTrack>
      </Slider>,
    );
    const thumb = screen.getByRole<HTMLInputElement>("slider", { name: "Volume" });
    expect(thumb.value).toBe("30");
    expect(container.querySelector(".ui-slider")).not.toBeNull();
    expect(container.querySelector(".ui-slider__track")).not.toBeNull();
    expect(container.querySelector(".ui-slider__thumb")).not.toBeNull();
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const { container, rerender } = render(
      <Slider defaultValue={30} className="own">
        <SliderTrack className="own-track">
          <SliderThumb index={0} aria-label="Volume" className="own-thumb" />
        </SliderTrack>
      </Slider>,
    );
    expect(container.querySelector(".ui-slider")?.className).toBe("ui-slider own");
    expect(container.querySelector(".ui-slider__track")?.className).toBe(
      "ui-slider__track own-track",
    );
    expect(container.querySelector(".ui-slider__thumb")?.className).toBe(
      "ui-slider__thumb own-thumb",
    );
    rerender(
      <Slider defaultValue={30} unstyled className="own">
        <SliderTrack unstyled className="own-track">
          <SliderThumb index={0} aria-label="Volume" unstyled className="own-thumb" />
        </SliderTrack>
      </Slider>,
    );
    expect(container.querySelector(".own")?.className).toBe("own");
    expect(container.querySelector(".own-track")?.className).toBe("own-track");
    expect(container.querySelector(".own-thumb")?.className).toBe("own-thumb");
  });

  it("changes uncontrolled value from the keyboard and reports it", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <Slider defaultValue={30} onValueChange={onValueChange} aria-label="Volume">
        <SliderTrack>
          <SliderThumb index={0} aria-label="Volume" />
        </SliderTrack>
      </Slider>,
    );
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
    render(
      <Slider value={20} onValueChange={onValueChange} aria-label="Volume">
        <SliderTrack>
          <SliderThumb index={0} aria-label="Volume" />
        </SliderTrack>
      </Slider>,
    );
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
    const { rerender } = render(
      <Slider defaultValue={100} max={100} onValueChange={onValueChange} aria-label="Volume">
        <SliderTrack>
          <SliderThumb index={0} aria-label="Volume" />
        </SliderTrack>
      </Slider>,
    );
    const thumb = screen.getByRole<HTMLInputElement>("slider");
    thumb.focus();
    await user.keyboard("{ArrowRight}");
    expect(onValueChange).not.toHaveBeenCalled();
    rerender(
      <Slider defaultValue={30} disabled onValueChange={onValueChange} aria-label="Volume">
        <SliderTrack>
          <SliderThumb index={0} aria-label="Volume" />
        </SliderTrack>
      </Slider>,
    );
    screen.getByRole<HTMLInputElement>("slider").focus();
    await user.keyboard("{ArrowRight}");
    expect(onValueChange).not.toHaveBeenCalled();
  });
});
