import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "./input-otp";

@Component({
  selector: "dz-input-otp-test",
  imports: [InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator],
  template: `
    <dz-input-otp
      [maxLength]="4"
      [value]="value()"
      [defaultValue]="defaultValue()"
      [disabled]="disabled()"
      [unstyled]="unstyled()"
      [className]="className()"
      (onValueChange)="last.set($event)"
    >
      <dz-input-otp-group [unstyled]="unstyled()" [className]="groupClass()">
        <dz-input-otp-slot [index]="0" [unstyled]="unstyled()" [className]="slotClass()" />
        <dz-input-otp-slot [index]="1" [unstyled]="unstyled()" [className]="slotClass()" />
      </dz-input-otp-group>
      <dz-input-otp-separator [unstyled]="unstyled()" />
      <dz-input-otp-group [unstyled]="unstyled()">
        <dz-input-otp-slot [index]="2" [unstyled]="unstyled()" />
        <dz-input-otp-slot [index]="3" [unstyled]="unstyled()" />
      </dz-input-otp-group>
    </dz-input-otp>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly disabled = input(false);
  readonly unstyled = input(false);
  readonly className = input("");
  readonly groupClass = input("group");
  readonly slotClass = input("slot");
  readonly last = signal("");
}

function inputOf(fixture: ReturnType<typeof TestBed.createComponent<TestHost>>) {
  return fixture.nativeElement.querySelector("input") as HTMLInputElement;
}

describe("InputOTP", () => {
  it("renders groups and slots with base classes and a separator", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-input-otp")).not.toBeNull();
    expect(element.querySelectorAll(".ui-input-otp__group")).toHaveLength(2);
    expect(element.querySelectorAll(".ui-input-otp__slot")).toHaveLength(4);
    expect(element.querySelector(".ui-input-otp__separator")).not.toBeNull();
    expect(element.querySelector("input")).not.toBeNull();
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-input-otp")?.className).toContain("ui-input-otp");
    expect(element.querySelector(".ui-input-otp__group")?.className).toContain(
      "ui-input-otp__group",
    );
    expect(element.querySelector(".ui-input-otp__group")?.className).toContain("group");
    expect(element.querySelector(".ui-input-otp__slot")?.className).toContain("ui-input-otp__slot");
    expect(element.querySelector(".ui-input-otp__slot")?.className).toContain("slot");
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    expect(element.querySelector(".own")).not.toBeNull();
    expect(element.querySelectorAll("[class*='ui-']")).toHaveLength(0);
    expect(element.querySelector("dz-input-otp-group div")?.className).toBe("group");
    expect(element.querySelector("dz-input-otp-slot")?.className).toBe("slot");
  });

  it("reports typed values from uncontrolled input", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const field = inputOf(fixture);
    await userEvent.type(field, "12");
    fixture.detectChanges();
    expect(fixture.componentInstance.last()).toBe("12");
    expect(field.value).toBe("12");
  });

  it("keeps the controlled value while reporting typed text", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("value", "98");
    fixture.detectChanges();
    const field = inputOf(fixture);
    expect(field.value).toBe("98");
    await userEvent.type(field, "12");
    fixture.detectChanges();
    expect(fixture.componentInstance.last()).toBe("982");
    expect(field.value).toBe("98");
  });

  it("caps the value at maxLength and marks disabled input", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const field = inputOf(fixture);
    await userEvent.type(field, "123456");
    fixture.detectChanges();
    expect(field.value.length).toBeLessThanOrEqual(4);
    expect(field.maxLength).toBe(4);
    fixture.componentRef.setInput("disabled", true);
    fixture.detectChanges();
    expect(inputOf(fixture)).toBeDisabled();
  });
});
