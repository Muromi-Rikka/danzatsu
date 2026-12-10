import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./checkbox";

@Component({
  selector: "dz-checkbox-test",
  imports: [Checkbox],
  template: `
    <dz-checkbox
      [checked]="checked()"
      [defaultChecked]="defaultChecked()"
      [disabled]="disabled()"
      [unstyled]="unstyled()"
      [className]="className()"
      [indicatorClassName]="indicatorClassName()"
      aria-label="Stream tokens as they arrive"
      (onCheckedChange)="changes.set($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly checked = input<boolean | "indeterminate">();
  readonly defaultChecked = input<boolean | "indeterminate">();
  readonly disabled = input(false);
  readonly unstyled = input(false);
  readonly className = input("");
  readonly indicatorClassName = input("");
  readonly changes = signal<unknown>(undefined);
}

describe("Checkbox", () => {
  it("renders the ui-sdk checkbox with the base class and its indicator", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("defaultChecked", true);
    fixture.detectChanges();
    const control = fixture.nativeElement.querySelector("button");
    expect(control.className).toBe("ui-checkbox");
    expect(control.getAttribute("aria-checked")).toBe("true");
    expect(fixture.nativeElement.querySelector(".ui-checkbox__indicator")).not.toBeNull();
  });

  it("keeps the caller's class and indicator class; unstyled drops both", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("className", "own");
    fixture.componentRef.setInput("indicatorClassName", "own-indicator");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("button").className).toBe("ui-checkbox own");
    expect(fixture.nativeElement.querySelector(".ui-checkbox__indicator")?.className).toBe(
      "ui-checkbox__indicator own-indicator",
    );
    fixture.componentRef.setInput("unstyled", true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("button").className).toBe("own");
    expect(fixture.nativeElement.querySelector(".own-indicator")).not.toBeNull();
  });

  it("toggles uncontrolled state and reports onCheckedChange", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const control = fixture.nativeElement.querySelector("button");
    await user.click(control);
    fixture.detectChanges();
    expect(fixture.componentInstance.changes()).toBe(true);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("stays on the controlled checked value while reporting the request", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("checked", true);
    fixture.detectChanges();
    const control = fixture.nativeElement.querySelector("button");
    await user.click(control);
    fixture.detectChanges();
    expect(fixture.componentInstance.changes()).toBe(false);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("toggles from Space through the ui-sdk keyboard handling", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const control = fixture.nativeElement.querySelector("button");
    control.focus();
    await user.keyboard(" ");
    fixture.detectChanges();
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("disabled", true);
    fixture.detectChanges();
    await user.click(fixture.nativeElement.querySelector("button"));
    expect(fixture.componentInstance.changes()).toBeUndefined();
  });
});
