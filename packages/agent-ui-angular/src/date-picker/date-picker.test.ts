import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { DatePicker } from "./date-picker";

const flush = async (fixture: ComponentFixture<unknown>) => {
  await fixture.whenStable();
  fixture.detectChanges();
};

@Component({
  selector: "dz-date-picker-test",
  imports: [DatePicker],
  template: `
    <dz-date-picker
      mode="single"
      defaultMonth="2026-10"
      today="2026-10-16"
      [closeOnSelect]="true"
      (onValueChange)="value.set($event)"
    ></dz-date-picker>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly value = signal<unknown>(undefined);
}

@Component({
  selector: "dz-date-picker-unstyled-test",
  imports: [DatePicker],
  template: `
    <dz-date-picker
      mode="single"
      defaultMonth="2026-10"
      today="2026-10-16"
      [unstyled]="true"
      className="own-picker"
    ></dz-date-picker>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class UnstyledHost {}

@Component({
  selector: "dz-date-picker-range-test",
  imports: [DatePicker],
  template: `
    <dz-date-picker
      mode="range"
      [defaultValue]="range"
      defaultMonth="2026-10"
      today="2026-10-16"
    ></dz-date-picker>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class RangeHost {
  readonly range: readonly [string, string] = ["2026-10-05", "2026-10-12"];
}

@Component({
  selector: "dz-date-picker-controlled-test",
  imports: [DatePicker],
  template: `
    <dz-date-picker
      mode="single"
      defaultMonth="2026-10"
      today="2026-10-16"
      [open]="open()"
    ></dz-date-picker>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ControlledHost {
  readonly open = input(false);
}

describe("DatePicker", () => {
  it("renders the root class", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const root = fixture.nativeElement.querySelector(".ui-date-picker") as HTMLElement;
    expect(root).not.toBeNull();
    expect(fixture.nativeElement.querySelector("input")).not.toBeNull();
    const trigger = fixture.nativeElement.querySelector("button") as HTMLButtonElement;
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
  });

  it("opens the calendar from the trigger and selects a date", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector("button") as HTMLButtonElement;
    await userEvent.click(trigger);
    await flush(fixture);
    const day = Array.from(fixture.nativeElement.querySelectorAll("[role='gridcell']")).find(
      (cell) => (cell as HTMLElement).textContent?.trim() === "20",
    ) as HTMLElement;
    expect(day).not.toBeNull();
    await userEvent.click(day);
    await flush(fixture);
    expect(fixture.componentInstance.value()).toBe("2026-10-20");
  });

  it("drops ui- classes when unstyled", () => {
    const fixture = TestBed.createComponent(UnstyledHost);
    fixture.detectChanges();
    const root = document.querySelector(".own-picker") as HTMLElement;
    expect(root.className).toBe("own-picker");
  });

  it("renders two inputs and the range in range mode", () => {
    const fixture = TestBed.createComponent(RangeHost);
    fixture.detectChanges();
    const inputs = fixture.nativeElement.querySelectorAll("input");
    expect(inputs.length).toBe(2);
    expect((inputs[0] as HTMLInputElement).value).toBe("10/05/2026");
    expect((inputs[1] as HTMLInputElement).value).toBe("10/12/2026");
    expect(fixture.nativeElement.querySelector(".ui-date-picker")).not.toBeNull();
  });

  it("opens the popup when the controlled open input becomes true", async () => {
    const fixture = TestBed.createComponent(ControlledHost);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("[role='dialog']")).toBeNull();
    fixture.componentRef.setInput("open", true);
    fixture.detectChanges();
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).not.toBeNull();
    expect(fixture.nativeElement.querySelector("[role='grid']")).not.toBeNull();
  });
});
