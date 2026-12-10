import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { createResizableController } from "@ui-sdk/angular/resizable";
import { describe, expect, it, vi } from "vitest";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "./resizable";

@Component({
  selector: "dz-resizable-test",
  imports: [ResizablePanelGroup, ResizablePanel, ResizableHandle],
  template: `
    <dz-resizable-panel-group
      [direction]="direction()"
      [controller]="controller"
      [unstyled]="unstyled()"
      [className]="rootClass()"
      (onLayoutChange)="onChange($event)"
    >
      <dz-resizable-panel [defaultSize]="50" [unstyled]="unstyled()" [className]="panelClass()">
        Left
      </dz-resizable-panel>
      <dz-resizable-handle
        ariaLabel="Resize"
        [withHandle]="withHandle()"
        [unstyled]="unstyled()"
        [className]="handleClass()"
      />
      <dz-resizable-panel [defaultSize]="50" [unstyled]="unstyled()" [className]="panelClass()">
        Right
      </dz-resizable-panel>
    </dz-resizable-panel-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly direction = input<"horizontal" | "vertical">("horizontal");
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly panelClass = input("");
  readonly handleClass = input("");
  readonly withHandle = input(false);
  readonly controller = createResizableController();
  readonly onChange = vi.fn();
}

function create() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

describe("Resizable", () => {
  it("renders the group, panels and a separator handle with base classes", () => {
    const fixture = create();
    const element = fixture.nativeElement as HTMLElement;
    const group = element.querySelector(".ui-resizable");
    expect(group?.getAttribute("data-orientation")).toBe("horizontal");
    expect(element.querySelectorAll(".ui-resizable__panel")).toHaveLength(2);
    const handle = element.querySelector(".ui-resizable__handle");
    const handleHost = element.querySelector("dz-resizable-handle")!;
    expect(handle?.getAttribute("aria-label")).toBe("Resize");
    expect(handleHost.getAttribute("aria-orientation")).toBe("vertical");
    expect(element.textContent).toContain("Left");
  });

  it("stacks panels when direction is vertical", async () => {
    const fixture = create();
    fixture.componentRef.setInput("direction", "vertical");
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-resizable")?.getAttribute("data-orientation")).toBe(
      "vertical",
    );
    expect(element.querySelector("dz-resizable-handle")?.getAttribute("aria-orientation")).toBe(
      "horizontal",
    );
  });

  it("forwards layout changes from the ui-sdk controller", async () => {
    const fixture = create();
    const controller = fixture.componentInstance.controller;
    await vi.waitFor(() => expect(controller.getLayout()).toHaveLength(2));
    controller.setLayout([30, 70]);
    await vi.waitFor(() => expect(fixture.componentInstance.onChange).toHaveBeenCalled());
  });

  it("renders the grip when withHandle is set", () => {
    const fixture = create();
    fixture.componentRef.setInput("withHandle", true);
    fixture.detectChanges();
    const grip = (fixture.nativeElement as HTMLElement).querySelector(".ui-resizable__grip");
    expect(grip?.getAttribute("aria-hidden")).toBe("true");
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = create();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("rootClass", "own");
    fixture.componentRef.setInput("panelClass", "panel");
    fixture.componentRef.setInput("handleClass", "handle");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-resizable")).toBeNull();
    expect(element.querySelector(".ui-resizable__panel")).toBeNull();
    expect(element.querySelector(".ui-resizable__handle")).toBeNull();
    expect(element.querySelector(".own")?.className).toBe("own");
    expect(element.querySelector(".panel")?.className).toBe("panel");
    expect(element.querySelector(".handle")?.className).toBe("handle");
  });

  it("updates when direction changes after render", async () => {
    const fixture = create();
    const group = () => (fixture.nativeElement as HTMLElement).querySelector(".ui-resizable");
    expect(group()?.getAttribute("data-orientation")).toBe("horizontal");
    fixture.componentRef.setInput("direction", "vertical");
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(group()?.getAttribute("data-orientation")).toBe("vertical");
  });
});
