import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { type ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Textarea } from "./textarea";

@Component({
  selector: "dz-textarea-test",
  imports: [Textarea],
  template: `
    <dz-textarea
      aria-label="Notes"
      [aria-invalid]="'true'"
      [unstyled]="unstyled()"
      [className]="rootClass()"
      [placeholder]="placeholder()"
      [rows]="4"
      [defaultValue]="defaultValue()"
      (onValueChange)="valueChange.emit($event)"
    ></dz-textarea>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly placeholder = input("");
  readonly defaultValue = input<string>();
  readonly valueChange = output<string>();
}

afterEach(() => {
  document.body.replaceChildren();
});

function textareaOf(fixture: ComponentFixture<TestHost>) {
  return fixture.nativeElement.querySelector("textarea") as HTMLTextAreaElement;
}

describe("Textarea", () => {
  it("renders the base class and forwards native props", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentRef.setInput("placeholder", "Say more");
    fixture.detectChanges();
    const textarea = textareaOf(fixture);
    expect(textarea.className).toBe("ui-textarea");
    expect(textarea.getAttribute("placeholder")).toBe("Say more");
    expect(textarea.getAttribute("rows")).toBe("4");
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
  });

  it("forwards the initial value", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentRef.setInput("defaultValue", "Hello");
    fixture.detectChanges();
    expect(textareaOf(fixture).textContent).toBe("Hello");
  });

  it("reports typed values through onValueChange", async () => {
    const user = userEvent.setup();
    const spy = vi.fn();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentInstance.valueChange.subscribe(spy);
    fixture.detectChanges();
    await user.type(textareaOf(fixture), "abc");
    expect(spy.mock.calls.at(-1)?.[0]).toBe("abc");
  });

  it("drops every ui- class when unstyled", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    document.body.append(fixture.nativeElement);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("rootClass", "own");
    fixture.detectChanges();
    expect(textareaOf(fixture).className).toBe("own");
  });
});
