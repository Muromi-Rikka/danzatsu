import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Label } from "./label";

@Component({
  selector: "dz-label-test",
  imports: [Label],
  template: `
    <dz-label [for]="forInput()" [unstyled]="unstyled()" [className]="className()">Name</dz-label>
    <input id="name" aria-label="Name" />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly forInput = input("name");
  readonly unstyled = input(false);
  readonly className = input("");
}

describe("Label", () => {
  it("renders the base class and names the control", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const label = fixture.nativeElement.querySelector("label")!;
    expect(label.className).toBe("ui-label");
    expect(label.getAttribute("for")).toBe("name");
  });

  it("focuses the control when pressed", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await userEvent.click(fixture.nativeElement.querySelector("label"));
    expect(fixture.nativeElement.querySelector("input")).toHaveFocus();
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("label").className).toBe("own");
  });
});
