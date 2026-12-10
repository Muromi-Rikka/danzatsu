import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "./drawer";
import { DrawerTrigger as UiDrawerTrigger } from "@ui-sdk/angular/drawer";

const flush = async (fixture: ComponentFixture<unknown>) => {
  await fixture.whenStable();
  fixture.detectChanges();
};

async function clickWithoutNavigation(link: HTMLAnchorElement) {
  const preventNavigation = (event: Event) => event.preventDefault();
  window.addEventListener("click", preventNavigation);
  try {
    await userEvent.click(link);
  } finally {
    window.removeEventListener("click", preventNavigation);
  }
}

@Component({
  selector: "dz-drawer-test",
  imports: [
    Drawer,
    DrawerTrigger,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    DrawerDescription,
    DrawerHandle,
    DrawerFooter,
    DrawerClose,
  ],
  template: `
    <dz-drawer (onOpenChange)="changes.set($event)">
      <dz-drawer-trigger>Open drawer</dz-drawer-trigger>
      <dz-drawer-content>
        <dz-drawer-header>
          <dz-drawer-title>Recent runs</dz-drawer-title>
          <dz-drawer-description
            >Swipe or drag the sheet to browse earlier runs.</dz-drawer-description
          >
        </dz-drawer-header>
        <dz-drawer-handle ariaLabel="Resize">Resize</dz-drawer-handle>
        <dz-drawer-footer>
          <dz-drawer-close>Close</dz-drawer-close>
        </dz-drawer-footer>
      </dz-drawer-content>
    </dz-drawer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly changes = signal<boolean | undefined>(undefined);
}

@Component({
  selector: "dz-drawer-side-test",
  imports: [Drawer, DrawerTrigger, DrawerContent, DrawerHandle, DrawerTitle],
  template: `
    <dz-drawer side="right">
      <dz-drawer-trigger>Open panel</dz-drawer-trigger>
      <dz-drawer-content side="right">
        <dz-drawer-handle ariaLabel="Resize" className="own">Resize</dz-drawer-handle>
        <dz-drawer-title>Run details</dz-drawer-title>
      </dz-drawer-content>
    </dz-drawer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class SideHost {}

@Component({
  selector: "dz-drawer-unstyled-test",
  imports: [Drawer, DrawerTrigger, DrawerContent, DrawerTitle],
  template: `
    <dz-drawer>
      <dz-drawer-trigger>Open</dz-drawer-trigger>
      <dz-drawer-content [unstyled]="true" className="own">
        <dz-drawer-title>Plain</dz-drawer-title>
      </dz-drawer-content>
    </dz-drawer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class UnstyledHost {}

@Component({
  selector: "dz-drawer-as-child-test",
  imports: [Drawer, DrawerContent, DrawerTitle, UiDrawerTrigger],
  template: `
    <dz-drawer>
      <a uiDrawerTrigger class="ui-drawer__trigger" href="/filters">Filters</a>
      <dz-drawer-content>
        <dz-drawer-title>Filters</dz-drawer-title>
      </dz-drawer-content>
    </dz-drawer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AsChildHost {}

@Component({
  selector: "dz-drawer-controlled-test",
  imports: [Drawer, DrawerTrigger, DrawerContent, DrawerTitle],
  template: `
    <dz-drawer [open]="open()">
      <dz-drawer-trigger>Controlled</dz-drawer-trigger>
      <dz-drawer-content>
        <dz-drawer-title>Controlled drawer</dz-drawer-title>
      </dz-drawer-content>
    </dz-drawer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ControlledHost {
  readonly open = signal<boolean>(true);
}

describe("Drawer", () => {
  it("opens from the bottom by default with its parts", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector("button") as HTMLButtonElement;
    expect(trigger.classList.contains("ui-drawer__trigger")).toBe(true);
    await userEvent.click(trigger);
    await flush(fixture);
    const dialog = fixture.nativeElement.querySelector("[role='dialog']") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(dialog.classList.contains("ui-drawer__content")).toBe(true);
    expect(dialog.getAttribute("data-side")).toBe("bottom");
    expect(fixture.nativeElement.querySelector(".ui-drawer__title")?.textContent).toBe(
      "Recent runs",
    );
    expect(fixture.nativeElement.querySelector(".ui-drawer__description")?.textContent).toBe(
      "Swipe or drag the sheet to browse earlier runs.",
    );
    const handle = fixture.nativeElement.querySelector(
      "button.ui-drawer__handle",
    ) as HTMLButtonElement;
    expect(handle.getAttribute("aria-label")).toBe("Resize");
    expect(fixture.nativeElement.querySelector(".ui-drawer__overlay")).not.toBeNull();
    expect(fixture.nativeElement.querySelector(".ui-drawer__close")?.textContent).toBe("Close");
    expect(fixture.componentInstance.changes()).toBe(true);
  });

  it("slides from the requested side and styles the grabber", async () => {
    const fixture = TestBed.createComponent(SideHost);
    fixture.detectChanges();
    await userEvent.click(fixture.nativeElement.querySelector("button") as HTMLButtonElement);
    await flush(fixture);
    const dialog = fixture.nativeElement.querySelector("[role='dialog']") as HTMLElement;
    expect(dialog.getAttribute("data-side")).toBe("right");
    const handle = fixture.nativeElement.querySelector(
      "button.ui-drawer__handle",
    ) as HTMLButtonElement;
    expect(handle.classList.contains("ui-drawer__handle")).toBe(true);
    expect(handle.classList.contains("own")).toBe(true);
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector("button") as HTMLButtonElement;
    await userEvent.click(trigger);
    await flush(fixture);
    const dialog = fixture.nativeElement.querySelector("[role='dialog']") as HTMLElement;
    await userEvent.type(dialog, "{Escape}");
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("drops ui- classes when the content is unstyled", async () => {
    const fixture = TestBed.createComponent(UnstyledHost);
    fixture.detectChanges();
    await userEvent.click(fixture.nativeElement.querySelector("button") as HTMLButtonElement);
    await flush(fixture);
    const dialog = fixture.nativeElement.querySelector("[role='dialog']") as HTMLElement;
    expect(dialog.className).toBe("own");
    expect(dialog.hasAttribute("data-slot")).toBe(true);
  });

  it("closes when the controlled open input becomes false", async () => {
    @Component({
      selector: "dz-drawer-controlled-test",
      imports: [Drawer, DrawerTrigger, DrawerContent, DrawerTitle],
      template: `
        <dz-drawer [open]="open()">
          <dz-drawer-trigger>Controlled</dz-drawer-trigger>
          <dz-drawer-content>
            <dz-drawer-title>Controlled drawer</dz-drawer-title>
          </dz-drawer-content>
        </dz-drawer>
      `,
      changeDetection: ChangeDetectionStrategy.OnPush,
    })
    class ControlledHost {
      readonly open = signal<boolean>(true);
    }
    TestBed.configureTestingModule({ imports: [ControlledHost] });
    const fixture = TestBed.createComponent(ControlledHost);
    fixture.detectChanges();
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).not.toBeNull();
    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).toBeNull();
  });

  it("renders the single child as the trigger with asChild", async () => {
    const fixture = TestBed.createComponent(AsChildHost);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector("a") as HTMLAnchorElement;
    expect(link.className).toBe("ui-drawer__trigger");
    expect(link.getAttribute("href")).toBe("/filters");
    await clickWithoutNavigation(link);
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).not.toBeNull();
  });
});
