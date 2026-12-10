import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RadioGroup, RadioGroupItem } from "./radio-group";

@Component({
  selector: "dz-radio-group-test",
  imports: [RadioGroup, RadioGroupItem],
  template: `
    <dz-radio-group
      [value]="value()"
      [defaultValue]="defaultValue()"
      [disabled]="disabled()"
      [unstyled]="unstyled()"
      [className]="rootClass()"
      ariaLabel="Plan"
      (onValueChange)="onChange($event)"
    >
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-radio-group-item
          value="one"
          [unstyled]="unstyled()"
          [className]="itemClass()"
          ariaLabel="One"
        />
        <span>One</span>
      </div>
      <div style="display: flex; align-items: center; gap: 10px">
        <dz-radio-group-item
          value="two"
          [unstyled]="unstyled()"
          [className]="itemClass()"
          ariaLabel="Two"
        />
        <span>Two</span>
      </div>
    </dz-radio-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly value = input<string | null | undefined>(undefined);
  readonly defaultValue = input<string | null>("one");
  readonly disabled = input(false);
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly itemClass = input("");
  readonly onChange = vi.fn();
}

function create() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

function radios(fixture: { nativeElement: HTMLElement }) {
  return fixture.nativeElement.querySelectorAll<HTMLButtonElement>("button.ui-radio-group__item");
}

describe("RadioGroup", () => {
  it("renders a radiogroup with item classes and the default checked item", async () => {
    const fixture = create();
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const group = element.querySelector(".ui-radio-group, .own")!;
    expect(group.className).toBe("ui-radio-group");
    const items = radios(fixture);
    expect(items[0]!.className).toBe("ui-radio-group__item");
    expect(items[0]!.getAttribute("aria-checked")).toBe("true");
    expect(items[1]!.getAttribute("aria-checked")).toBe("false");
    expect(element.querySelectorAll(".ui-radio-group__indicator")).toHaveLength(1);
  });

  it("keeps caller classes; unstyled drops every ui- class", () => {
    const fixture = create();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("rootClass", "own");
    fixture.componentRef.setInput("itemClass", "item");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-radio-group, .own")!.className).toBe("own");
    fixture.componentRef.setInput("unstyled", false);
    fixture.componentRef.setInput("rootClass", "own");
    fixture.componentRef.setInput("itemClass", "item");
    fixture.detectChanges();
    const group = element.querySelector(".ui-radio-group, .own")!;
    expect(group.classList.contains("ui-radio-group")).toBe(true);
    expect(group.classList.contains("own")).toBe(true);
    const item = element.querySelector("button.ui-radio-group__item")!;
    expect(item.classList.contains("ui-radio-group__item")).toBe(true);
    expect(item.classList.contains("item")).toBe(true);
  });

  it("selects uncontrolled items and reports onValueChange", async () => {
    const fixture = create();
    const two = radios(fixture)[1]!;
    await userEvent.click(two);
    fixture.detectChanges();
    expect(fixture.componentInstance.onChange).toHaveBeenCalledTimes(1);
    expect(two.getAttribute("aria-checked")).toBe("true");
    expect(radios(fixture)[0]!.getAttribute("aria-checked")).toBe("false");
  });

  it("keeps the controlled value while reporting the requested one", async () => {
    const fixture = create();
    fixture.componentRef.setInput("value", "one");
    fixture.detectChanges();
    await userEvent.click(radios(fixture)[1]!);
    fixture.detectChanges();
    expect(fixture.componentInstance.onChange).toHaveBeenCalled();
    expect(fixture.componentInstance.onChange.mock.calls[0]![0]).toBe("two");
    expect(radios(fixture)[0]!.getAttribute("aria-checked")).toBe("true");
  });

  it("moves the selection with the arrow keys", async () => {
    const fixture = create();
    const first = radios(fixture)[0]!;
    first.focus();
    await userEvent.keyboard("{ArrowDown}");
    fixture.detectChanges();
    expect(radios(fixture)[1]!.getAttribute("aria-checked")).toBe("true");
  });

  it("ignores selection while disabled", async () => {
    const fixture = create();
    fixture.componentRef.setInput("disabled", true);
    fixture.detectChanges();
    await userEvent.click(radios(fixture)[1]!);
    fixture.detectChanges();
    expect(fixture.componentInstance.onChange).not.toHaveBeenCalled();
    expect(
      (fixture.nativeElement as HTMLElement)
        .querySelector(".ui-radio-group, .own")!
        .hasAttribute("data-disabled"),
    ).toBe(true);
  });
});
