import { ChangeDetectionStrategy, Component, signal, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Accordion as UiAccordion } from "@ui-sdk/angular/accordion";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./accordion";

@Component({
  selector: "dz-accordion-test",
  imports: [Accordion, AccordionItem, AccordionTrigger, AccordionContent],
  template: `
    <dz-accordion
      [type]="type()"
      [value]="value()"
      [unstyled]="unstyled()"
      [className]="rootClass()"
      [collapsible]="true"
      (onValueChange)="value.set($event)"
    >
      <dz-accordion-item value="one" [unstyled]="unstyled()" className="own-item">
        <dz-accordion-trigger [unstyled]="unstyled()" className="own-trigger">
          First
        </dz-accordion-trigger>
        <dz-accordion-content [unstyled]="unstyled()">First content</dz-accordion-content>
      </dz-accordion-item>
      <dz-accordion-item value="two">
        <dz-accordion-trigger>Second</dz-accordion-trigger>
        <dz-accordion-content>Second content</dz-accordion-content>
      </dz-accordion-item>
    </dz-accordion>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly type = input<"single" | "multiple">("single");
  readonly value = signal<readonly string[] | undefined>(undefined);
  readonly unstyled = input(false);
  readonly rootClass = input("");
}

describe("Accordion", () => {
  it("renders the root and item classes and maps type to multiple", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("type", "multiple");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-accordion")).not.toBeNull();
    expect(element.querySelector(".ui-accordion__item")).not.toBeNull();
    expect(element.querySelector("button.ui-accordion__trigger")?.textContent?.trim()).toBe(
      "First",
    );
  });

  it("expands and collapses from the trigger", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector("button.ui-accordion__trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await userEvent.click(trigger);
    fixture.detectChanges();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    await userEvent.click(trigger);
    fixture.detectChanges();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("keeps the caller's class and drops ui- classes when unstyled", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("rootClass", "own-root");
    fixture.componentRef.setInput("type", "multiple");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".own-root")?.className).toBe("own-root");
    expect(element.querySelector("button")?.className).toBe("own-trigger");
  });

  it("opens the panel when the controlled value changes", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentInstance.value.set(["one"]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const ui = fixture.debugElement.children[0].injector.get(UiAccordion);
    expect(ui.value()).toEqual(["one"]);
    expect(
      fixture.nativeElement
        .querySelector("button.ui-accordion__trigger")
        .getAttribute("aria-expanded"),
    ).toBe("true");
    fixture.componentInstance.value.set(["two"]);
    fixture.detectChanges();
    expect(
      fixture.nativeElement
        .querySelectorAll("button.ui-accordion__trigger")[1]
        .getAttribute("aria-expanded"),
    ).toBe("true");
  });
});
