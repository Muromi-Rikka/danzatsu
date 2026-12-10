import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import { Skeleton } from "./skeleton";

@Component({
  selector: "dz-skeleton-test",
  imports: [Skeleton],
  template: `
    <dz-skeleton
      [unstyled]="unstyled()"
      [className]="rootClass()"
      [aria-hidden]="content() ? false : null"
    >
      @if (content()) {
        {{ content() }}
      }
    </dz-skeleton>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly content = input("");
  readonly unstyled = input(false);
  readonly rootClass = input("");
}

function create(): ReturnType<typeof TestBed.createComponent<TestHost>> {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function skeleton(fixture: ReturnType<typeof create>): HTMLElement {
  return fixture.nativeElement.querySelector(".ui-skeleton")!;
}

describe("Skeleton", () => {
  it("renders a pulsing block hidden from assistive technology", () => {
    const fixture = create();
    const block = fixture.nativeElement.querySelector("div")!;
    expect(block.className).toBe("ui-skeleton");
    expect(block.getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps content visible when it has children", () => {
    const fixture = create();
    fixture.componentRef.setInput("content", "Loading");
    fixture.detectChanges();
    fixture.detectChanges();
    const block = skeleton(fixture);
    expect(block.textContent).toContain("Loading");
    expect(block.hasAttribute("aria-hidden")).toBe(false);
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = create();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("rootClass", "own");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("div")!.className).toBe("own");
  });
});
