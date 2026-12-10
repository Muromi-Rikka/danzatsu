import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "./popover";

@Component({
  selector: "dz-popover-test",
  imports: [
    Popover,
    PopoverTrigger,
    PopoverContent,
    PopoverHeader,
    PopoverTitle,
    PopoverDescription,
    PopoverAnchor,
  ],
  template: `
    <dz-popover [open]="open()" (onOpenChange)="onOpenChange($event)">
      <dz-popover-anchor className="anchor" />
      <dz-popover-trigger>{{ triggerText() }}</dz-popover-trigger>
      <dz-popover-content [unstyled]="unstyled()" [className]="contentClass()">
        <dz-popover-header>
          <dz-popover-title [unstyled]="unstyled()">Dimensions</dz-popover-title>
          <dz-popover-description [unstyled]="unstyled()">
            Set the layout size.
          </dz-popover-description>
        </dz-popover-header>
      </dz-popover-content>
    </dz-popover>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly open = input<boolean | undefined>(undefined);
  readonly triggerText = input("Open popover");
  readonly unstyled = input(false);
  readonly contentClass = input("");
  readonly onOpenChange = vi.fn();
}

function create() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

async function settle(fixture: ReturnType<typeof create>) {
  await fixture.whenStable();
  fixture.detectChanges();
}

function dialog(fixture: ReturnType<typeof create>) {
  return (fixture.nativeElement as HTMLElement).querySelector("[role='dialog']");
}

describe("Popover", () => {
  it("opens in place with its parts and the trigger's popup ARIA", async () => {
    const fixture = create();
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector("button")!;
    expect(trigger.className).toBe("ui-popover__trigger");
    expect(trigger.getAttribute("aria-haspopup")).toBeTruthy();
    await userEvent.click(trigger);
    await settle(fixture);
    const panel = dialog(fixture)!;
    expect(panel.className).toBe("ui-popover__content");
    expect(element.querySelector(".ui-popover__title")?.textContent).toBe("Dimensions");
    expect(element.querySelector(".ui-popover__description")?.textContent?.trim()).toBe(
      "Set the layout size.",
    );
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const fixture = create();
    fixture.componentRef.setInput("triggerText", "Open");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const trigger = element.querySelector("button")!;
    await userEvent.click(trigger);
    await settle(fixture);
    const panel = dialog(fixture)!;
    expect(panel).not.toBeNull();
    await userEvent.type(panel, "{Escape}");
    await settle(fixture);
    await settle(fixture);
    expect(dialog(fixture)).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("closes on an outside press", async () => {
    const fixture = create();
    const trigger = (fixture.nativeElement as HTMLElement).querySelector("button")!;
    await userEvent.click(trigger);
    await settle(fixture);
    expect(dialog(fixture)).not.toBeNull();
    await userEvent.click(document.body);
    await settle(fixture);
    await settle(fixture);
    expect(dialog(fixture)).toBeNull();
  });

  it("drops ui- classes when the content is unstyled and renders the anchor", async () => {
    const fixture = create();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("contentClass", "own");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".anchor")).not.toBeNull();
    await userEvent.click(element.querySelector("button")!);
    await settle(fixture);
    expect(dialog(fixture)?.className).toBe("own");
  });

  it("opens when open changes after render", async () => {
    const fixture = create();
    expect(dialog(fixture)).toBeNull();
    fixture.componentRef.setInput("open", true);
    fixture.detectChanges();
    await settle(fixture);
    expect(dialog(fixture)).not.toBeNull();
    fixture.componentRef.setInput("open", false);
    fixture.detectChanges();
    await settle(fixture);
    expect(dialog(fixture)).toBeNull();
  });
});
