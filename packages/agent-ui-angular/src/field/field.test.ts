import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { Input as UiInput } from "@ui-sdk/angular/input";
import { describe, expect, it } from "vitest";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldTitle,
} from "./field";

@Component({
  selector: "dz-field-test",
  imports: [
    Field,
    FieldContent,
    FieldDescription,
    FieldError,
    FieldGroup,
    FieldLabel,
    FieldLegend,
    FieldSeparator,
    FieldSet,
    FieldTitle,
  ],
  template: `
    <dz-field-set [unstyled]="unstyled()">
      <dz-field-legend [variant]="variant()" [unstyled]="unstyled()">Profile</dz-field-legend>
      <dz-field-group [orientation]="orientation()" [unstyled]="unstyled()">
        <dz-field [orientation]="orientation()" [unstyled]="unstyled()" [className]="rootClass()">
          <dz-field-content [unstyled]="unstyled()">
            <dz-field-title [unstyled]="unstyled()">Name</dz-field-title>
            <dz-field-description [unstyled]="unstyled()">
              How others see you.
            </dz-field-description>
          </dz-field-content>
        </dz-field>
      </dz-field-group>
    </dz-field-set>
    <dz-field-label [unstyled]="unstyled()" [className]="labelClass()" for="name-input">
      Label
    </dz-field-label>
    <dz-field-description [unstyled]="unstyled()">Dropped</dz-field-description>
    <dz-field-separator [unstyled]="unstyled()" />
    <dz-field-separator [unstyled]="unstyled()">or</dz-field-separator>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly orientation = input<"vertical" | "horizontal">("vertical");
  readonly variant = input<"legend" | "label">("legend");
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly labelClass = input("");
}

@Component({
  selector: "dz-field-reset-test",
  imports: [Field, FieldDescription, FieldError, FieldLabel, UiInput],
  template: `
    <dz-field [invalid]="true">
      <dz-field-label>Email</dz-field-label>
      <input uiInput id="email" />
      <dz-field-description>Help text</dz-field-description>
      <dz-field-error [match]="true">Required</dz-field-error>
    </dz-field>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class WiringHost {}

@Component({
  selector: "dz-field-set-test",
  imports: [Field, FieldSet],
  template: `
    <dz-field-set [disabled]="true">
      <dz-field>Field</dz-field>
    </dz-field-set>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class DisabledHost {}

describe("Field", () => {
  it("renders the field parts with base classes and options", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("variant", "label");
    fixture.componentRef.setInput("orientation", "horizontal");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-field__set")).not.toBeNull();
    expect(element.querySelector(".ui-field__legend")?.getAttribute("data-variant")).toBe("label");
    expect(element.querySelector(".ui-field__group")?.getAttribute("data-orientation")).toBe(
      "horizontal",
    );
    expect(element.querySelector(".ui-field")?.getAttribute("data-orientation")).toBe("horizontal");
    expect(element.querySelector(".ui-field__content")).not.toBeNull();
    expect(element.querySelector(".ui-field__title")?.textContent).toBe("Name");
    expect(element.querySelector(".ui-field__description")?.textContent?.trim()).toBe(
      "How others see you.",
    );
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("rootClass", "own");
    fixture.componentRef.setInput("labelClass", "label");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const field = element.querySelector(".ui-field")!;
    expect(field.classList.contains("ui-field")).toBe(true);
    expect(field.classList.contains("own")).toBe(true);
    const label = element.querySelector(".ui-field__label")!;
    expect(label.classList.contains("ui-field__label")).toBe(true);
    expect(label.classList.contains("label")).toBe(true);
    fixture.componentRef.setInput("unstyled", true);
    fixture.detectChanges();
    expect(element.querySelector(".own")?.className).toBe("own");
    expect(element.querySelector(".own")!.hasAttribute("data-orientation")).toBe(false);
    expect(element.querySelector(".label")?.className).toBe("label");
    expect(element.querySelectorAll("[class*='ui-']").length).toBe(0);
  });

  it("wires the label, description, error and invalid state to the control", async () => {
    TestBed.configureTestingModule({ imports: [WiringHost] });
    const fixture = TestBed.createComponent(WiringHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const input = element.querySelector("input")!;
    await fixture.whenStable();
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const describedBy = (input.getAttribute("aria-describedby") ?? "").split(" ");
    const description = element.querySelector(".ui-field__description");
    const error = element.querySelector(".ui-field__error");
    expect(description?.id).toBeTruthy();
    expect(error?.id).toBeTruthy();
    expect(describedBy).toContain(description!.id);
    expect(describedBy).toContain(error!.id);
    expect(element.textContent).toContain("Required");
  });

  it("renders a separator with and without content", async () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const separators = element.querySelectorAll(".ui-field__separator");
    expect(separators).toHaveLength(2);
    expect(separators[0]!.getAttribute("data-content")).toBe("false");
    expect(separators[0]!.querySelector(".ui-field__separator-content")).toBeNull();
    expect(separators[1]!.getAttribute("data-content")).toBe("true");
    expect(separators[1]!.querySelector(".ui-field__separator-content")?.textContent?.trim()).toBe(
      "or",
    );
  });

  it("disables a field set through the ui-sdk fieldset", () => {
    TestBed.configureTestingModule({ imports: [DisabledHost] });
    const fixture = TestBed.createComponent(DisabledHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-field__set")?.getAttribute("data-disabled")).toBe("true");
    expect(element.querySelector("fieldset")?.hasAttribute("disabled")).toBe(true);
  });
});
