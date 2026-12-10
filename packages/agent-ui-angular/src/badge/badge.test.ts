import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import { Badge, type BadgeVariant } from "./badge";

@Component({
  selector: "dz-badge-test",
  imports: [Badge],
  template: `<dz-badge
    [id]="id()"
    [variant]="variant()"
    [unstyled]="unstyled()"
    [className]="className()"
    >Beta</dz-badge
  >`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly variant = input<BadgeVariant>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly id = input<string>();
}

function render() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

function badge(fixture: ReturnType<typeof render>): HTMLElement {
  return (fixture.nativeElement as HTMLElement).querySelector("span") as HTMLElement;
}

describe("Badge", () => {
  it("renders the default variant", () => {
    const element = badge(render());
    expect(element.className).toBe("ui-badge");
    expect(element.getAttribute("data-variant")).toBe("default");
    expect(element.textContent?.trim()).toBe("Beta");
  });

  it("keeps the caller's class and switches variant", () => {
    const fixture = render();
    fixture.componentRef.setInput("variant", "outline");
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    const element = badge(fixture);
    expect(element.className).toBe("ui-badge own");
    expect(element.getAttribute("data-variant")).toBe("outline");
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = render();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    const element = badge(fixture);
    expect(element.className).toBe("own");
    expect(element.hasAttribute("data-variant")).toBe(false);
  });

  it("renders the badge as a span with its text", () => {
    const element = badge(render());
    expect(element.tagName).toBe("SPAN");
    expect(element.textContent).toBe("Beta");
  });

  it("forwards native props", () => {
    const fixture = render();
    fixture.componentRef.setInput("id", "b1");
    fixture.detectChanges();
    expect(badge(fixture).getAttribute("id")).toBe("b1");
  });
});
