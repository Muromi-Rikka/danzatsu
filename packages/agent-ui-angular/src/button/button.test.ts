import { ChangeDetectionStrategy, Component, signal, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";

@Component({
  selector: "dz-button-test",
  imports: [Button],
  template: `
    <dz-button
      [variant]="variant()"
      [size]="size()"
      [unstyled]="unstyled()"
      [className]="className()"
      [disabled]="disabled()"
      (onAction)="pressed.set(pressed() + 1)"
    >
      Save
    </dz-button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly variant = input<"default" | "outline" | "link">("default");
  readonly size = input<"default" | "sm">("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly disabled = input(false);
  readonly pressed = signal(0);
}

describe("Button", () => {
  it("renders the default variant and size as data attributes", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector("button");
    expect(button.className).toBe("ui-button");
    expect(button.getAttribute("data-variant")).toBe("default");
    expect(button.getAttribute("data-size")).toBe("default");
  });

  it("keeps the caller's class beside the base class and switches variant and size", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("variant", "outline");
    fixture.componentRef.setInput("size", "sm");
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector("button");
    expect(button.className.split(" ").sort()).toEqual(["own", "ui-button"]);
    expect(button.getAttribute("data-variant")).toBe("outline");
    expect(button.getAttribute("data-size")).toBe("sm");
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector("button");
    expect(button.className).toBe("own");
    expect(button.hasAttribute("data-variant")).toBe(false);
    expect(button.hasAttribute("data-size")).toBe(false);
  });

  it("runs onClick from the ui-sdk behavior and ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await user.click(fixture.nativeElement.querySelector("button"));
    expect(fixture.componentInstance.pressed()).toBe(1);
    fixture.componentRef.setInput("disabled", true);
    fixture.detectChanges();
    await user.click(fixture.nativeElement.querySelector("button"));
    expect(fixture.componentInstance.pressed()).toBe(1);
  });

  it("emits the action through the component output", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const spy = vi.fn();
    fixture.debugElement.children[0]?.injector.get(Button).onAction.subscribe(spy);
    await user.click(fixture.nativeElement.querySelector("button"));
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
