import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toggle, type ToggleSize, type ToggleVariant } from "./toggle";

@Component({
  selector: "dz-toggle-test",
  imports: [Toggle],
  template: `
    <dz-toggle
      [variant]="variant()"
      [size]="size()"
      [unstyled]="unstyled()"
      [className]="rootClass()"
      [pressed]="pressed()"
      [defaultPressed]="defaultPressed()"
      [disabled]="disabled()"
      (onPressedChange)="pressedChange.emit($event)"
    >
      Bold
    </dz-toggle>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly variant = input<ToggleVariant>("default");
  readonly size = input<ToggleSize>("default");
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly pressed = input<boolean>();
  readonly defaultPressed = input<boolean>();
  readonly disabled = input(false);
  readonly pressedChange = output<boolean>();
}

afterEach(() => {
  document.body.replaceChildren();
});

function controlOf(fixture: ComponentFixture<TestHost>): HTMLElement {
  return fixture.nativeElement.querySelector("button") as HTMLElement;
}

describe("Toggle", () => {
  it("renders the ui-sdk toggle with default variant and size", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const control = controlOf(fixture);
    expect(control.className).toBe("ui-toggle");
    expect(control.getAttribute("data-variant")).toBe("default");
    expect(control.getAttribute("data-size")).toBe("default");
    expect(control.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the caller's class and switches variant and size; unstyled drops all", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentRef.setInput("variant", "outline");
    fixture.componentRef.setInput("size", "sm");
    fixture.componentRef.setInput("rootClass", "own");
    fixture.detectChanges();
    const control = controlOf(fixture);
    expect(control.classList.contains("ui-toggle")).toBe(true);
    expect(control.classList.contains("own")).toBe(true);
    expect(control.getAttribute("data-variant")).toBe("outline");
    expect(control.getAttribute("data-size")).toBe("sm");
    fixture.componentRef.setInput("unstyled", true);
    fixture.detectChanges();
    const next = controlOf(fixture);
    expect(next.className).toBe("own");
    expect(next.hasAttribute("data-variant")).toBe(false);
    expect(next.hasAttribute("data-size")).toBe(false);
  });

  it("toggles uncontrolled state and reports onPressedChange", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentInstance.pressedChange.subscribe(spy);
    fixture.detectChanges();
    await user.click(controlOf(fixture));
    fixture.detectChanges();
    expect(spy.mock.calls.at(-1)?.[0]).toBe(true);
    expect(controlOf(fixture).getAttribute("aria-pressed")).toBe("true");
  });

  it("stays on the controlled pressed value while reporting the request", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentInstance.pressedChange.subscribe(spy);
    fixture.componentRef.setInput("pressed", true);
    fixture.detectChanges();
    await user.click(controlOf(fixture));
    fixture.detectChanges();
    expect(spy.mock.calls.at(-1)?.[0]).toBe(false);
    expect(controlOf(fixture).getAttribute("aria-pressed")).toBe("true");
  });

  it("toggles from the keyboard and ignores presses while disabled", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const control = controlOf(fixture);
    control.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(control.getAttribute("aria-pressed")).toBe("true");
    const disabledFixture = TestBed.createComponent(TestHost);
    document.body.append(disabledFixture.nativeElement);
    disabledFixture.componentRef.setInput("disabled", true);
    disabledFixture.detectChanges();
    const disabled = controlOf(disabledFixture);
    expect(disabled.getAttribute("aria-pressed")).toBe("false");
    await user.click(disabled);
    disabledFixture.detectChanges();
    expect(disabled.getAttribute("aria-pressed")).toBe("false");
  });
});
