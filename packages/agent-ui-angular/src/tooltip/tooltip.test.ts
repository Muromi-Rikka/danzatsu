import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

@Component({
  selector: "dz-tooltip-test",
  imports: [Tooltip, TooltipTrigger, TooltipContent, TooltipProvider],
  template: `
    <dz-tooltip-provider [delayDuration]="0">
      <dz-tooltip [open]="open()" [defaultOpen]="defaultOpen()">
        <dz-tooltip-trigger>Copy</dz-tooltip-trigger>
        <dz-tooltip-content [unstyled]="unstyled()" [className]="unstyled() ? 'own' : 'own'">
          Saves your changes
        </dz-tooltip-content>
      </dz-tooltip>
    </dz-tooltip-provider>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly open = input<boolean | undefined>();
  readonly defaultOpen = input<boolean | undefined>();
  readonly unstyled = input(false);
}

function contentOf(fixture: ReturnType<typeof TestBed.createComponent<TestHost>>): HTMLElement {
  return fixture.nativeElement.querySelector(".ui-tooltip__content") as HTMLElement;
}

function pointerLeave(element: HTMLElement) {
  const event = new Event("pointerleave") as Event & {
    clientX: number;
    clientY: number;
    pointerType: string;
  };
  Object.assign(event, { clientX: 1000, clientY: 1000, pointerType: "mouse" });
  element.dispatchEvent(event);
}

describe("Tooltip", () => {
  it("opens on hover with the tooltip role and the arrow", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector(".ui-tooltip__trigger") as HTMLElement;
    expect(trigger.className).toBe("ui-tooltip__trigger");
    await userEvent.hover(trigger);
    const tip = contentOf(fixture);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(tip.hasAttribute("data-open")).toBe(true);
    });
    expect(tip.className).toBe("ui-tooltip__content own");
    expect(tip.textContent).toContain("Saves your changes");
    expect(tip.getAttribute("role")).toBe("tooltip");
    expect(tip.querySelector(".ui-tooltip__arrow")).not.toBeNull();
  });

  it("opens on keyboard focus and closes on Escape", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const tip = contentOf(fixture);
    await userEvent.tab();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(tip.hasAttribute("data-open")).toBe(true);
    });
    await userEvent.keyboard("{Escape}");
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(tip.hasAttribute("data-open")).toBe(false);
    });
    expect(tip.isConnected).toBe(true);
  });

  it("closes when the pointer leaves the trigger", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector(".ui-tooltip__trigger") as HTMLElement;
    const tip = contentOf(fixture);
    await userEvent.hover(trigger);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(tip.hasAttribute("data-open")).toBe(true);
    });
    pointerLeave(trigger);
    pointerLeave(tip);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(tip.hasAttribute("data-open")).toBe(false);
    });
  });

  it("opens with the tooltip role and the arrow", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("open", true);
    fixture.detectChanges();
    const tip = fixture.nativeElement.querySelector(".ui-tooltip__content");
    expect(tip).not.toBeNull();
    expect(tip.getAttribute("role")).toBe("tooltip");
    expect(fixture.nativeElement.querySelector(".ui-tooltip__trigger")).not.toBeNull();
    expect(fixture.nativeElement.querySelector(".ui-tooltip__arrow")).not.toBeNull();
    expect(tip.textContent).toContain("Saves your changes");
  });

  it("keeps the content closed when not open", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const tip = fixture.nativeElement.querySelector(".ui-tooltip__content");
    expect(tip?.hasAttribute("data-closed")).toBe(true);
  });

  it("opens uncontrolled from defaultOpen", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("defaultOpen", true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-tooltip__content")).not.toBeNull();
  });

  it("drops ui- classes when the content is unstyled", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("open", true);
    fixture.componentRef.setInput("unstyled", true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-tooltip__content")).toBeNull();
    expect(fixture.nativeElement.querySelector(".own")).not.toBeNull();
  });
});
