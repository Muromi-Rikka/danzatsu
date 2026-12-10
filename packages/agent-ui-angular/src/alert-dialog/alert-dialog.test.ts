import { ChangeDetectionStrategy, Component, ComponentFixture, input, output } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
  type AlertDialogActionVariant,
  type AlertDialogSize,
} from "./alert-dialog";
import { AlertDialogTrigger as UiAlertDialogTrigger } from "@ui-sdk/angular/alert-dialog";

@Component({
  selector: "dz-alert-dialog-test",
  imports: [
    AlertDialog,
    AlertDialogTrigger,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogCancel,
    AlertDialogAction,
  ],
  template: `
    <dz-alert-dialog [dismissible]="dismissible()" (onOpenChange)="onOpenChange.emit($event)">
      <dz-alert-dialog-trigger>Delete</dz-alert-dialog-trigger>
      <dz-alert-dialog-content [size]="size()" [unstyled]="unstyled()" [className]="className()">
        <dz-alert-dialog-header>
          <dz-alert-dialog-title>Delete this draft?</dz-alert-dialog-title>
          <dz-alert-dialog-description>This action cannot be undone.</dz-alert-dialog-description>
        </dz-alert-dialog-header>
        <dz-alert-dialog-footer>
          <dz-alert-dialog-cancel [size]="size()">Cancel</dz-alert-dialog-cancel>
          <dz-alert-dialog-action [size]="size()" [variant]="actionVariant()">
            Delete
          </dz-alert-dialog-action>
        </dz-alert-dialog-footer>
      </dz-alert-dialog-content>
    </dz-alert-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly dismissible = input(false);
  readonly size = input<AlertDialogSize>("default");
  readonly actionVariant = input<AlertDialogActionVariant>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly onOpenChange = output<boolean>();
}

@Component({
  selector: "dz-alert-dialog-portal-test",
  imports: [
    AlertDialog,
    AlertDialogTrigger,
    AlertDialogPortal,
    AlertDialogContent,
    AlertDialogTitle,
    AlertDialogDescription,
  ],
  template: `
    <dz-alert-dialog>
      <dz-alert-dialog-trigger>Open</dz-alert-dialog-trigger>
      <dz-alert-dialog-portal [inline]="true">
        <dz-alert-dialog-content>
          <dz-alert-dialog-title>Plain</dz-alert-dialog-title>
          <dz-alert-dialog-description>No classes.</dz-alert-dialog-description>
        </dz-alert-dialog-content>
      </dz-alert-dialog-portal>
    </dz-alert-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class PortalHost {}

@Component({
  selector: "dz-alert-dialog-as-child-test",
  imports: [AlertDialog, AlertDialogContent, AlertDialogTitle, UiAlertDialogTrigger],
  template: `
    <dz-alert-dialog>
      <a uiAlertDialogTrigger class="ui-alert-dialog__trigger" href="/danger">Danger zone</a>
      <dz-alert-dialog-content>
        <dz-alert-dialog-title>Delete this draft?</dz-alert-dialog-title>
      </dz-alert-dialog-content>
    </dz-alert-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AsChildHost {}

async function settle(
  fixture: ComponentFixture<unknown>,
  predicate: () => boolean,
  tries = 60,
): Promise<boolean> {
  for (let index = 0; index < tries; index += 1) {
    fixture.detectChanges();
    if (predicate()) return true;
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
  fixture.detectChanges();
  return predicate();
}

async function clickWithoutNavigation(link: HTMLAnchorElement) {
  const preventNavigation = (event: Event) => event.preventDefault();
  window.addEventListener("click", preventNavigation);
  try {
    await userEvent.click(link);
  } finally {
    window.removeEventListener("click", preventNavigation);
  }
}

function dialog(): HTMLElement | null {
  return document.querySelector('[role="alertdialog"]');
}

function triggerOf(fixture: ComponentFixture<unknown>): HTMLButtonElement {
  return (fixture.nativeElement as HTMLElement).querySelector(
    "button.ui-alert-dialog__trigger",
  ) as HTMLButtonElement;
}

async function openDialog(fixture: ComponentFixture<unknown>): Promise<HTMLElement> {
  await userEvent.click(triggerOf(fixture));
  await settle(fixture, () => dialog() !== null);
  const element = dialog();
  if (!element) throw new Error("alert dialog did not open");
  return element;
}

function buttonIn(element: HTMLElement, name: string): HTMLButtonElement {
  const buttons = Array.from(element.querySelectorAll("button"));
  const match = buttons.find((button) => button.textContent?.trim() === name);
  if (!match) throw new Error(`no button named ${name}`);
  return match;
}

describe("AlertDialog", () => {
  it("opens with the alert dialog role and its parts keep their classes", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = triggerOf(fixture);
    expect(trigger.getAttribute("aria-haspopup")).toBeTruthy();
    const element = await openDialog(fixture);
    expect(element.className).toBe("ui-alert-dialog__content");
    expect(element.getAttribute("data-size")).toBe("default");
    expect(document.querySelector(".ui-alert-dialog__title")?.textContent?.trim()).toBe(
      "Delete this draft?",
    );
    expect(buttonIn(element, "Cancel").getAttribute("data-variant")).toBe("outline");
    expect(buttonIn(element, "Delete").getAttribute("data-variant")).toBe("default");
  });

  it("does not close on Escape and closes from Cancel, returning focus", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = triggerOf(fixture);
    const element = await openDialog(fixture);
    await userEvent.type(element, "{Escape}");
    await settle(fixture, () => false, 5);
    expect(dialog()).not.toBeNull();
    await userEvent.click(buttonIn(element, "Cancel"));
    await settle(fixture, () => dialog() === null);
    expect(dialog()).toBeNull();
    await settle(fixture, () => document.activeElement === trigger);
    expect(document.activeElement).toBe(trigger);
  });

  it("applies the sm size and destructive action variant", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("size", "sm");
    fixture.componentRef.setInput("actionVariant", "destructive");
    fixture.detectChanges();
    const element = await openDialog(fixture);
    expect(element.getAttribute("data-size")).toBe("sm");
    const action = buttonIn(element, "Delete");
    expect(action.getAttribute("data-variant")).toBe("destructive");
    expect(action.getAttribute("data-size")).toBe("sm");
  });

  it("drops ui- classes on the content when unstyled", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.detectChanges();
    const element = await openDialog(fixture);
    expect(element.className).toBe("own");
    expect(element.hasAttribute("data-size")).toBe(false);
  });

  it("renders the trigger as a button and keeps the content out of the page", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = triggerOf(fixture);
    expect(trigger.tagName).toBe("BUTTON");
    expect(trigger.textContent?.trim()).toBe("Delete");
    expect(dialog()).toBeNull();
  });

  it("stays in place through the portal's inline default", async () => {
    const fixture = TestBed.createComponent(PortalHost);
    fixture.detectChanges();
    const element = await openDialog(fixture);
    expect((fixture.nativeElement as HTMLElement).contains(element)).toBe(true);
  });

  it("emits the open change event", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const spy = vi.fn();
    fixture.componentInstance.onOpenChange.subscribe(spy);
    await openDialog(fixture);
    expect(spy).toHaveBeenCalledWith(true);
  });

  it("renders the single child as the trigger with asChild", async () => {
    const fixture = TestBed.createComponent(AsChildHost);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector("a") as HTMLAnchorElement;
    expect(link.className).toBe("ui-alert-dialog__trigger");
    expect(link.getAttribute("href")).toBe("/danger");
    await clickWithoutNavigation(link);
    await settle(fixture, () => dialog() !== null);
    expect(dialog()).not.toBeNull();
  });
});
