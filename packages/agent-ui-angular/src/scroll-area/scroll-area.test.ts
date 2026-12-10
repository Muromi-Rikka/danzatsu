import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import { ScrollArea, ScrollBar } from "./scroll-area";

@Component({
  selector: "dz-scroll-area-test",
  imports: [ScrollArea, ScrollBar],
  template: `
    <dz-scroll-area [unstyled]="unstyled()" [className]="rootClass()" [style]="{ height: '120px' }">
      <p>Release notes</p>
      @if (horizontal()) {
        <dz-scroll-bar orientation="horizontal" [unstyled]="unstyled()" />
      }
    </dz-scroll-area>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly horizontal = input(false);
}

function create() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

describe("ScrollArea", () => {
  it("renders the root, viewport, content and a default vertical scrollbar", async () => {
    const fixture = create();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const root = element.querySelector(".ui-scroll-area");
    expect(root).toBeTruthy();
    expect(element.querySelector(".ui-scroll-area__viewport")).toBeTruthy();
    expect(element.querySelector(".ui-scroll-area__content")?.textContent?.trim()).toBe(
      "Release notes",
    );
    const scrollbar = element.querySelector(".ui-scroll-area__scrollbar");
    expect(scrollbar?.getAttribute("data-orientation")).toBe("vertical");
    expect(element.querySelector(".ui-scroll-area__thumb")).toBeTruthy();
    expect(element.textContent).toContain("Release notes");
  });

  it("renders a horizontal scrollbar when ScrollBar asks for one", async () => {
    const fixture = create();
    fixture.componentRef.setInput("horizontal", true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const bars = Array.from(element.querySelectorAll(".ui-scroll-area__scrollbar"));
    expect(bars.map((bar) => bar.getAttribute("data-orientation"))).toEqual(
      expect.arrayContaining(["vertical", "horizontal"]),
    );
  });

  it("keeps the caller's class beside the base class", () => {
    const fixture = create();
    fixture.componentRef.setInput("rootClass", "own");
    fixture.detectChanges();
    const root = (fixture.nativeElement as HTMLElement).querySelector(".ui-scroll-area");
    expect(root?.className).toBe("ui-scroll-area own");
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = create();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("rootClass", "own");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".own")?.className).toBe("own");
    expect(element.querySelector(".ui-scroll-area__viewport")).toBeNull();
    expect(element.querySelector(".ui-scroll-area__scrollbar")).toBeNull();
  });
});
