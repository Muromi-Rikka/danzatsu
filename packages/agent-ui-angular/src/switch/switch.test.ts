import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Switch, type SwitchSize } from "./switch";

@Component({
  selector: "dz-switch-test",
  imports: [Switch],
  template: `
    <dz-switch
      [size]="size()"
      [className]="rootClass()"
      [unstyled]="unstyled()"
      [checked]="checked()"
      [defaultChecked]="defaultChecked()"
      [disabled]="disabled()"
      aria-label="Notifications"
      (onCheckedChange)="checkedChange.emit($event)"
    ></dz-switch>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly size = input<SwitchSize>("default");
  readonly rootClass = input("");
  readonly unstyled = input(false);
  readonly checked = input<boolean>();
  readonly defaultChecked = input<boolean>();
  readonly disabled = input(false);
  readonly checkedChange = output<boolean>();
}

afterEach(() => {
  document.body.replaceChildren();
});

function createHost() {
  const fixture = TestBed.createComponent(TestHost);
  document.body.append(fixture.nativeElement);
  return fixture;
}

describe("Switch", () => {
  it("renders the ui-sdk switch with the base class, default size and thumb", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = createHost();
    fixture.detectChanges();
    const control = fixture.nativeElement.querySelector(".ui-switch") as HTMLElement;
    expect(control).not.toBeNull();
    expect(control.className).toBe("ui-switch");
    expect(control.getAttribute("data-size")).toBe("default");
    expect(control.getAttribute("aria-checked")).toBe("false");
    expect(control.getAttribute("aria-label")).toBe("Notifications");
    expect(fixture.nativeElement.querySelector(".ui-switch__thumb")).not.toBeNull();
  });

  it("keeps the caller's class and renders the small size; unstyled drops all", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = createHost();
    fixture.componentRef.setInput("size", "sm");
    fixture.componentRef.setInput("rootClass", "own");
    fixture.detectChanges();
    const control = fixture.nativeElement.querySelector(".ui-switch") as HTMLElement;
    expect(control.classList.contains("ui-switch")).toBe(true);
    expect(control.classList.contains("own")).toBe(true);
    expect(control.getAttribute("data-size")).toBe("sm");
    fixture.componentRef.setInput("unstyled", true);
    fixture.detectChanges();
    const next = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
    expect(next.className).toBe("own");
    expect(next.hasAttribute("data-size")).toBe(false);
  });

  it("toggles uncontrolled state and reports onCheckedChange", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = createHost();
    fixture.componentInstance.checkedChange.subscribe(spy);
    fixture.detectChanges();
    const control = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
    await user.click(control);
    fixture.detectChanges();
    expect(spy.mock.calls.at(-1)?.[0]).toBe(true);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("stays on the controlled checked value while reporting the request", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = createHost();
    fixture.componentInstance.checkedChange.subscribe(spy);
    fixture.componentRef.setInput("checked", true);
    fixture.detectChanges();
    const control = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
    await user.click(control);
    fixture.detectChanges();
    expect(spy.mock.calls.at(-1)?.[0]).toBe(false);
    expect(control.getAttribute("aria-checked")).toBe("true");
  });

  it("toggles from Space and ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = createHost();
    fixture.componentInstance.checkedChange.subscribe(spy);
    fixture.detectChanges();
    const control = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
    control.focus();
    await user.keyboard(" ");
    fixture.detectChanges();
    expect(control.getAttribute("aria-checked")).toBe("true");
    expect(spy.mock.calls.at(-1)?.[0]).toBe(true);
    spy.mockClear();
    fixture.componentRef.setInput("disabled", true);
    fixture.componentRef.setInput("defaultChecked", false);
    fixture.detectChanges();
    const disabled = fixture.nativeElement.querySelector('[role="switch"]') as HTMLElement;
    await user.click(disabled);
    expect(spy).not.toHaveBeenCalled();
  });
});
