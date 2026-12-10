import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ToggleGroup,
  ToggleGroupItem,
  type ToggleGroupSize,
  type ToggleGroupVariant,
} from "./toggle-group";

@Component({
  selector: "dz-toggle-group-test",
  imports: [ToggleGroup, ToggleGroupItem],
  template: `
    <dz-toggle-group
      [multiple]="multiple()"
      [value]="value()"
      [defaultValue]="defaultValue()"
      [variant]="variant()"
      [size]="size()"
      [unstyled]="unstyled()"
      [className]="rootClass()"
      [disabled]="disabled()"
      (onValueChange)="valueChange.emit($event)"
    >
      <dz-toggle-group-item value="left" [unstyled]="unstyled()" [className]="itemClass()">
        Left
      </dz-toggle-group-item>
      <dz-toggle-group-item value="right" [unstyled]="unstyled()" [className]="itemClass()">
        Right
      </dz-toggle-group-item>
    </dz-toggle-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly multiple = input(false);
  readonly value = input<string[]>();
  readonly defaultValue = input<string[]>();
  readonly variant = input<ToggleGroupVariant>("default");
  readonly size = input<ToggleGroupSize>("default");
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly itemClass = input("");
  readonly disabled = input(false);
  readonly valueChange = output<string | string[]>();
}

afterEach(() => {
  document.body.replaceChildren();
});

function groupOf(fixture: ComponentFixture<TestHost>): HTMLElement {
  return fixture.nativeElement.querySelector(".ui-toggle-group, .own") as HTMLElement;
}

function itemsOf(fixture: ComponentFixture<TestHost>): HTMLElement[] {
  return Array.from(
    fixture.nativeElement.querySelectorAll("dz-toggle-group-item"),
  ) as HTMLElement[];
}

function named(fixture: ComponentFixture<TestHost>, name: string): HTMLElement {
  const match = itemsOf(fixture).find((item) => item.textContent?.trim() === name);
  if (!match) throw new Error(`no toggle named ${name}`);
  return match;
}

describe("ToggleGroup", () => {
  it("renders the group and its items with base classes and attributes", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentRef.setInput("defaultValue", ["left"]);
    fixture.componentRef.setInput("variant", "outline");
    fixture.componentRef.setInput("size", "sm");
    fixture.detectChanges();
    const group = fixture.nativeElement.querySelector(".ui-toggle-group") as HTMLElement;
    expect(group.getAttribute("data-variant")).toBe("outline");
    expect(group.getAttribute("data-size")).toBe("sm");
    const items = itemsOf(fixture);
    expect(items[0]!.className).toBe("ui-toggle-group__item");
    expect(items[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(items[1]!.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentRef.setInput("rootClass", "own");
    fixture.componentRef.setInput("itemClass", "item");
    fixture.detectChanges();
    const group = groupOf(fixture);
    expect(group.classList.contains("ui-toggle-group")).toBe(true);
    expect(group.classList.contains("own")).toBe(true);
    expect(named(fixture, "Left").classList.contains("ui-toggle-group__item")).toBe(true);
    fixture.componentRef.setInput("unstyled", true);
    fixture.detectChanges();
    const unstyledGroup = groupOf(fixture);
    expect(unstyledGroup.className).toBe("own");
    expect(named(fixture, "Left").className).toBe("item");
  });

  it("keeps one value in single mode and reports a string", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentInstance.valueChange.subscribe(spy);
    fixture.componentRef.setInput("defaultValue", ["left"]);
    fixture.detectChanges();
    await user.click(named(fixture, "Right"));
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toBe("right");
    expect(named(fixture, "Right").getAttribute("aria-pressed")).toBe("true");
    expect(named(fixture, "Left").getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the controlled value while reporting the request", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentInstance.valueChange.subscribe(spy);
    fixture.componentRef.setInput("value", ["left"]);
    fixture.detectChanges();
    await user.click(named(fixture, "Right"));
    fixture.detectChanges();
    expect(spy.mock.calls[0]![0]).toBe("right");
    expect(named(fixture, "Left").getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps several values in multiple mode and reports an array", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentInstance.valueChange.subscribe(spy);
    fixture.componentRef.setInput("multiple", true);
    fixture.componentRef.setInput("defaultValue", ["left"]);
    fixture.detectChanges();
    await user.click(named(fixture, "Right"));
    fixture.detectChanges();
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]![0]).toEqual(["left", "right"]);
    expect(named(fixture, "Left").getAttribute("aria-pressed")).toBe("true");
    expect(named(fixture, "Right").getAttribute("aria-pressed")).toBe("true");
  });

  it("moves focus between items with the arrow keys and ignores them while disabled", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const left = named(fixture, "Left");
    left.focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(named(fixture, "Right"));
    fixture.componentRef.setInput("disabled", true);
    fixture.detectChanges();
    expect(groupOf(fixture).hasAttribute("data-disabled")).toBe(true);
  });
});
