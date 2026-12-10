import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./collapsible";

@Component({
  selector: "dz-collapsible-test",
  imports: [Collapsible, CollapsibleTrigger, CollapsibleContent],
  template: `
    <dz-collapsible [unstyled]="unstyled()" [className]="className()">
      <dz-collapsible-trigger [unstyled]="unstyled()" [className]="unstyled() ? 'own-trigger' : ''">
        Details
      </dz-collapsible-trigger>
      <dz-collapsible-content [unstyled]="unstyled()">
        Fourteen tool calls, one approval and a cached prompt of 82 percent.
      </dz-collapsible-content>
    </dz-collapsible>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly unstyled = input(false);
  readonly className = input("");
}

describe("Collapsible", () => {
  it("renders classes and toggles open state", async () => {
    const user = userEvent.setup();
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-collapsible")?.className).toBe("ui-collapsible");
    const trigger = element.querySelector("button") as HTMLButtonElement;
    expect(trigger.className).toBe("ui-collapsible__trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    fixture.detectChanges();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    expect(element.querySelector(".ui-collapsible__content")).not.toBeNull();
  });

  it("drops ui- classes when unstyled", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own-root");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".own-root")?.className).toBe("own-root");
    expect(element.querySelector("button")?.className).toBe("own-trigger");
    expect(element.querySelector(".ui-collapsible")).toBeNull();
  });
});
