import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import { Separator } from "./separator";

@Component({
  selector: "dz-separator-test",
  imports: [Separator],
  template: `
    <dz-separator
      [orientation]="orientation()"
      [decorative]="decorative()"
      [unstyled]="unstyled()"
      [className]="rootClass()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly orientation = input<"horizontal" | "vertical">();
  readonly decorative = input(true);
  readonly unstyled = input(false);
  readonly rootClass = input("");
}

function create() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

function separator(fixture: ReturnType<typeof create>): HTMLElement {
  return fixture.nativeElement.querySelector("div")!;
}

describe("Separator", () => {
  it("renders a horizontal decorative line by default", () => {
    const fixture = create();
    const line = separator(fixture);
    expect(line.className).toBe("ui-separator");
    expect(line.getAttribute("data-orientation")).toBe("horizontal");
    expect(line.getAttribute("role")).toBe("none");
  });

  it("renders a vertical line", () => {
    const fixture = create();
    fixture.componentRef.setInput("orientation", "vertical");
    fixture.detectChanges();
    expect(separator(fixture).getAttribute("data-orientation")).toBe("vertical");
  });

  it("announces a semantic separator", () => {
    const fixture = create();
    fixture.componentRef.setInput("decorative", false);
    fixture.detectChanges();
    const line = separator(fixture);
    expect(line.getAttribute("role")).toBe("separator");
    expect(line.getAttribute("aria-orientation")).toBe("horizontal");
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = create();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("rootClass", "own");
    fixture.detectChanges();
    expect(separator(fixture).className).toBe("own");
  });
});
