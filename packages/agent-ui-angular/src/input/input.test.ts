import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Input } from "./input";

@Component({
  selector: "dz-input-test",
  imports: [Input],
  template: `
    <dz-input
      [defaultValue]="defaultValue()"
      [aria-label]="label()"
      [placeholder]="placeholder()"
      [type]="type()"
      [disabled]="disabled()"
      [unstyled]="unstyled()"
      [className]="className()"
      (onValueChange)="typed.set($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly defaultValue = input<string>();
  readonly label = input("Name");
  readonly placeholder = input<string>();
  readonly type = input("text");
  readonly disabled = input(false);
  readonly unstyled = input(false);
  readonly className = input("");
  readonly typed = signal("");
}

@Component({
  selector: "dz-input-reactivity-test",
  imports: [Input],
  template: `<dz-input aria-label="Reactive" [disabled]="disabled()" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class DisabledHost {
  readonly disabled = signal(false);
}

describe("Input", () => {
  it("reacts when the disabled prop changes after render", () => {
    TestBed.configureTestingModule({ imports: [DisabledHost] });
    const fixture = TestBed.createComponent(DisabledHost);
    fixture.detectChanges();
    const field = fixture.nativeElement.querySelector("input") as HTMLInputElement;
    expect(field).not.toBeDisabled();
    fixture.componentInstance.disabled.set(true);
    fixture.detectChanges();
    expect(field).toBeDisabled();
  });

  it("renders the base class and forwards native props", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("label", "Email");
    fixture.componentRef.setInput("placeholder", "you@example.com");
    fixture.componentRef.setInput("type", "email");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const field = element.querySelector("input")!;
    expect(field.className).toBe("ui-input");
    expect(field.getAttribute("placeholder")).toBe("you@example.com");
    expect(field.getAttribute("type")).toBe("email");
  });

  it("forwards the initial value", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("defaultValue", "Ada");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("input").value).toBe("Ada");
  });

  it("reports typed values through onValueChange", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const field = fixture.nativeElement.querySelector("input") as HTMLInputElement;
    await userEvent.type(field, "abc");
    fixture.detectChanges();
    expect(fixture.componentInstance.typed()).toBe("abc");
    expect(field.value).toBe("abc");
  });

  it("drops every ui- class when unstyled and keeps the disabled state", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.componentRef.setInput("disabled", true);
    fixture.detectChanges();
    const field = fixture.nativeElement.querySelector("input") as HTMLInputElement;
    expect(field.className).toBe("own");
    expect(field).toBeDisabled();
  });
});
