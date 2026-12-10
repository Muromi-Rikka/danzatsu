import { ChangeDetectionStrategy, Component } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import { AspectRatio } from "./aspect-ratio";

function create(): ComponentFixture<AspectRatio> {
  const fixture = TestBed.createComponent(AspectRatio);
  fixture.detectChanges();
  return fixture;
}

/** The ratio box is the host element itself. */
function box(fixture: ComponentFixture<AspectRatio>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

describe("AspectRatio", () => {
  it("renders the default 16 / 9 ratio inline", () => {
    const fixture = create();
    const element = box(fixture);
    expect(element.className).toBe("ui-aspect-ratio");
    expect(parseFloat(element.style.getPropertyValue("aspect-ratio"))).toBeCloseTo(16 / 9);
  });

  it("uses the ratio prop", () => {
    const fixture = create();
    fixture.componentRef.setInput("ratio", 4 / 3);
    fixture.detectChanges();
    expect(parseFloat(box(fixture).style.getPropertyValue("aspect-ratio"))).toBeCloseTo(4 / 3);
  });

  it("drops every ui- class when unstyled and keeps the ratio", () => {
    const fixture = create();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.componentRef.setInput("ratio", 1);
    fixture.detectChanges();
    const element = box(fixture);
    expect(element.className).toBe("own");
    expect(parseFloat(element.style.getPropertyValue("aspect-ratio"))).toBe(1);
  });

  it("projects the content inside the ratio box", () => {
    const fixture = TestBed.createComponent(AspectRatioHost);
    fixture.detectChanges();
    const element = (fixture.nativeElement as HTMLElement).querySelector("dz-aspect-ratio")!;
    expect(element.textContent?.trim()).toBe("Preview");
  });
});

@Component({
  selector: "dz-aspect-ratio-test",
  imports: [AspectRatio],
  template: `<dz-aspect-ratio>Preview</dz-aspect-ratio>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AspectRatioHost {}
