import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Slider, SliderThumb, SliderTrack } from "./slider";

@Component({
  selector: "dz-slider-test",
  imports: [Slider, SliderTrack, SliderThumb],
  template: `
    <dz-slider
      [value]="value()"
      [defaultValue]="defaultValue()"
      [min]="min()"
      [max]="max()"
      [disabled]="disabled()"
      [unstyled]="unstyled()"
      [className]="rootClass()"
      (onValueChange)="onValueChange($event)"
    >
      <dz-slider-track [unstyled]="unstyled()" [className]="trackClass()">
        <dz-slider-thumb
          [index]="0"
          ariaLabel="Volume"
          [unstyled]="unstyled()"
          [className]="thumbClass()"
        />
      </dz-slider-track>
    </dz-slider>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly value = input<number | number[]>();
  readonly defaultValue = input<number | number[]>();
  readonly min = input<number>();
  readonly max = input<number>();
  readonly disabled = input(false);
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly trackClass = input("");
  readonly thumbClass = input("");
  readonly onValueChange = vi.fn();
}

function create(inputs: Record<string, unknown> = {}): ComponentFixture<TestHost> {
  const fixture = TestBed.createComponent(TestHost);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function thumb(fixture: ComponentFixture<TestHost>): HTMLInputElement {
  return fixture.nativeElement.querySelector("input") as HTMLInputElement;
}

describe("Slider", () => {
  it("renders the accessible slider with track and thumb parts", () => {
    const fixture = create({ defaultValue: 30 });
    const input = thumb(fixture);
    expect(input.value).toBe("30");
    expect(input.getAttribute("aria-label")).toBe("Volume");
    expect(fixture.nativeElement.querySelector(".ui-slider")).not.toBeNull();
    expect(fixture.nativeElement.querySelector(".ui-slider__track")).not.toBeNull();
    expect(fixture.nativeElement.querySelector(".ui-slider__thumb")).not.toBeNull();
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const fixture = create({
      defaultValue: 30,
      rootClass: "own",
      trackClass: "own-track",
      thumbClass: "own-thumb",
    });
    const root = fixture.nativeElement.querySelector(".ui-slider") as HTMLElement;
    expect([...root.classList].sort((a, b) => a.localeCompare(b))).toEqual(["own", "ui-slider"]);
    expect(
      [...fixture.nativeElement.querySelector(".ui-slider__track")!.classList].sort((a, b) =>
        a.localeCompare(b),
      ),
    ).toEqual(["own-track", "ui-slider__track"]);
    expect(
      [...fixture.nativeElement.querySelector(".ui-slider__thumb")!.classList].sort((a, b) =>
        a.localeCompare(b),
      ),
    ).toEqual(["own-thumb", "ui-slider__thumb"]);

    fixture.componentRef.setInput("unstyled", true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".own")!.className).toBe("own");
    expect(fixture.nativeElement.querySelector(".own-track")!.className).toBe("own-track");
    expect(fixture.nativeElement.querySelector(".own-thumb")!.className).toBe("own-thumb");
  });

  it("changes uncontrolled value from the keyboard and reports it", async () => {
    const user = userEvent.setup();
    const fixture = create({ defaultValue: 30 });
    const input = thumb(fixture);
    input.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(fixture.componentInstance.onValueChange).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.onValueChange.mock.calls[0]![0]).toBe(31);
    expect(thumb(fixture).value).toBe("31");
  });

  it("keeps the controlled value while reporting moves", async () => {
    const user = userEvent.setup();
    const fixture = create({ value: 20 });
    const input = thumb(fixture);
    input.value = "21";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.onValueChange).toHaveBeenCalled();
    expect(fixture.componentInstance.onValueChange.mock.calls[0]![0]).toBe(21);
    expect(input.value).toBe("20");
  });

  it("clamps to min and max and ignores keys while disabled", async () => {
    const user = userEvent.setup();
    const fixture = create({ defaultValue: 100, max: 100 });
    const input = thumb(fixture);
    input.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(fixture.componentInstance.onValueChange).not.toHaveBeenCalled();

    fixture.componentRef.setInput("value", undefined);
    fixture.componentRef.setInput("defaultValue", 30);
    fixture.componentRef.setInput("disabled", true);
    fixture.detectChanges();
    const disabled = thumb(fixture);
    disabled.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(fixture.componentInstance.onValueChange).not.toHaveBeenCalled();
  });
});
