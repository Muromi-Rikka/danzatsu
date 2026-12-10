import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import { Progress, ProgressIndicator, ProgressTrack, ProgressValue } from "./progress";

@Component({
  selector: "dz-progress-test",
  imports: [Progress, ProgressTrack, ProgressIndicator, ProgressValue],
  template: `
    <dz-progress
      [value]="value()"
      [max]="max()"
      [ariaLabel]="label()"
      [unstyled]="unstyled()"
      [className]="rootClass()"
    >
      <dz-progress-track [unstyled]="unstyled()" [className]="trackClass()">
        <dz-progress-indicator [unstyled]="unstyled()" [className]="indicatorClass()" />
      </dz-progress-track>
      @if (text()) {
        <dz-progress-value [unstyled]="unstyled()" [className]="valueClass()">
          {{ text() }}
        </dz-progress-value>
      } @else {
        <dz-progress-value [unstyled]="unstyled()" [className]="valueClass()" />
      }
    </dz-progress>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly value = input<number | null | undefined>(40);
  readonly max = input<number | undefined>(100);
  readonly label = input("Upload");
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly trackClass = input("");
  readonly indicatorClass = input("");
  readonly valueClass = input("");
  readonly text = input("");
}

function create() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

describe("Progress", () => {
  it("renders the progressbar with value, track and indicator", async () => {
    const fixture = create();
    const element = fixture.nativeElement as HTMLElement;
    const bar = element.querySelector(".ui-progress")!;
    const host = element.querySelector("dz-progress")!;
    expect(bar.className).toBe("ui-progress");
    expect(host.getAttribute("aria-valuenow")).toBe("40");
    expect(host.getAttribute("aria-valuemax")).toBe("100");
    expect(element.querySelector(".ui-progress__track")).not.toBeNull();
    expect(element.querySelector(".ui-progress__indicator")).not.toBeNull();
    await fixture.whenStable();
    expect(element.querySelector(".ui-progress__value")?.textContent).toBe("40%");
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const fixture = create();
    fixture.componentRef.setInput("rootClass", "own");
    fixture.componentRef.setInput("trackClass", "track");
    fixture.componentRef.setInput("indicatorClass", "indicator");
    fixture.componentRef.setInput("valueClass", "value");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-progress")?.className).toBe("ui-progress own");
    expect(element.querySelector(".ui-progress__track")?.className).toBe(
      "ui-progress__track track",
    );
    expect(element.querySelector(".ui-progress__indicator")?.className).toBe(
      "ui-progress__indicator indicator",
    );
    expect(element.querySelector(".ui-progress__value")?.className).toBe(
      "ui-progress__value value",
    );
    fixture.componentRef.setInput("unstyled", true);
    fixture.detectChanges();
    expect(element.querySelector(".own")?.className).toBe("own");
    expect(element.querySelector(".track")?.className).toBe("track");
    expect(element.querySelector(".indicator")?.className).toBe("indicator");
    expect(element.querySelector(".value")?.className).toBe("value");
  });

  it("marks complete and indeterminate states from ui-sdk", async () => {
    const fixture = create();
    fixture.componentRef.setInput("value", 100);
    fixture.detectChanges();
    const bar = (fixture.nativeElement as HTMLElement).querySelector("[role='progressbar']")!;
    expect(bar.hasAttribute("data-complete")).toBe(true);
    expect(bar.getAttribute("aria-valuenow")).toBe("100");
    fixture.componentRef.setInput("value", undefined);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const indeterminate = (fixture.nativeElement as HTMLElement).querySelector(
      "[role='progressbar']",
    )!;
    expect(indeterminate.hasAttribute("data-indeterminate")).toBe(true);
    expect(indeterminate.hasAttribute("aria-valuenow")).toBe(false);
  });

  it("renders custom value text instead of the formatted percentage", async () => {
    const fixture = create();
    fixture.componentRef.setInput("value", 3);
    fixture.componentRef.setInput("max", 10);
    fixture.componentRef.setInput("label", undefined);
    fixture.componentRef.setInput("text", "3 of 10");
    fixture.detectChanges();
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector("[role='progressbar']")!.getAttribute("aria-valuenow")).toBe("3");
    expect(element.querySelector(".ui-progress__value")?.textContent?.trim()).toBe("3 of 10");
  });
});
