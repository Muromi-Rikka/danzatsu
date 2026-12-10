import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { By, TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";
import { DialogTrigger as UiDialogTrigger } from "@ui-sdk/angular/dialog";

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
  selector: "dz-dialog-test",
  imports: [
    Dialog,
    DialogTrigger,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
    DialogClose,
  ],
  template: `
    <dz-dialog (onOpenChange)="changes.set($event)">
      <dz-dialog-trigger className="own">Share</dz-dialog-trigger>
      <dz-dialog-content>
        <dz-dialog-header>
          <dz-dialog-title>Share link</dz-dialog-title>
          <dz-dialog-description>Anyone with the link can view it.</dz-dialog-description>
        </dz-dialog-header>
        <dz-dialog-footer>
          <dz-dialog-close>Done</dz-dialog-close>
        </dz-dialog-footer>
      </dz-dialog-content>
    </dz-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly changes = signal<boolean | undefined>(undefined);
}

@Component({
  selector: "dz-dialog-unstyled-test",
  imports: [Dialog, DialogTrigger, DialogContent, DialogTitle],
  template: `
    <dz-dialog (onOpenChange)="changes.set($event)">
      <dz-dialog-trigger className="own">Open</dz-dialog-trigger>
      <dz-dialog-content [unstyled]="true" className="own-content">
        <dz-dialog-title>Plain</dz-dialog-title>
      </dz-dialog-content>
    </dz-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class UnstyledHost {
  readonly changes = signal<boolean | undefined>(undefined);
}

@Component({
  selector: "dz-dialog-controlled-test",
  imports: [Dialog, DialogTrigger, DialogContent, DialogTitle],
  template: `
    <dz-dialog [open]="open()">
      <dz-dialog-trigger>Controlled</dz-dialog-trigger>
      <dz-dialog-content>
        <dz-dialog-title>Controlled dialog</dz-dialog-title>
      </dz-dialog-content>
    </dz-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ControlledHost {
  readonly open = signal<boolean | undefined>(undefined);
}

@Component({
  selector: "dz-dialog-as-child-test",
  imports: [Dialog, DialogContent, DialogTitle, UiDialogTrigger],
  template: `
    <dz-dialog>
      <a uiDialogTrigger class="ui-dialog__trigger" href="/share">Share</a>
      <dz-dialog-content>
        <dz-dialog-title>Share link</dz-dialog-title>
      </dz-dialog-content>
    </dz-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AsChildHost {}

describe("Dialog", () => {
  it("renders the trigger closed and opens the content on press", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector("button") as HTMLButtonElement;
    expect(trigger.classList.contains("ui-dialog__trigger")).toBe(true);
    expect(trigger.classList.contains("own")).toBe(true);
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.hasAttribute("data-open")).toBe(false);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).toBeNull();

    await userEvent.click(trigger);
    await flush(fixture);

    const dialog = fixture.nativeElement.querySelector("[role='dialog']") as HTMLElement;
    expect(dialog).not.toBeNull();
    expect(trigger.hasAttribute("data-open")).toBe(true);
    expect(fixture.nativeElement.querySelector(".ui-dialog__overlay")).not.toBeNull();
    expect(fixture.nativeElement.querySelector(".ui-dialog__title")?.textContent).toBe(
      "Share link",
    );
    expect(fixture.nativeElement.querySelector(".ui-dialog__description")?.textContent).toBe(
      "Anyone with the link can view it.",
    );
    expect(fixture.nativeElement.querySelector(".ui-dialog__close")?.textContent).toBe("Done");
    expect(fixture.componentInstance.changes()).toBe(true);
  });

  it("names and describes the dialog through the projected title and description", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await userEvent.click(fixture.nativeElement.querySelector("button"));
    await flush(fixture);
    const dialog = fixture.nativeElement.querySelector("[role='dialog']") as HTMLElement;
    const title = fixture.nativeElement.querySelector(".ui-dialog__title") as HTMLElement;
    const description = fixture.nativeElement.querySelector(
      ".ui-dialog__description",
    ) as HTMLElement;
    expect(dialog.getAttribute("aria-labelledby")).toBe(title.id);
    expect(dialog.getAttribute("aria-describedby")).toBe(description.id);
    expect(title.tagName).toBe("H2");
    expect(description.tagName).toBe("P");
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

  it("closes on an outside press", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await userEvent.click(fixture.nativeElement.querySelector("button"));
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).not.toBeNull();
    await userEvent.click(document.body);
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).toBeNull();
  });

  it("applies the portal defaults to the content and keeps caller classes", async () => {
    const fixture = TestBed.createComponent(UnstyledHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector("button") as HTMLButtonElement;
    await userEvent.click(trigger);
    await flush(fixture);
    const dialog = fixture.nativeElement.querySelector("[role='dialog']") as HTMLElement;
    expect(dialog.className).toBe("own-content");
    expect(dialog.hasAttribute("data-size")).toBe(false);
    expect(fixture.componentInstance.changes()).toBe(true);
    expect(trigger.classList.contains("own")).toBe(true);
    expect(fixture.nativeElement.querySelector(".ui-dialog__overlay")).not.toBeNull();
  });

  it("renders the single child as the trigger with asChild", async () => {
    const fixture = TestBed.createComponent(AsChildHost);
    fixture.detectChanges();
    const link = fixture.nativeElement.querySelector("a") as HTMLAnchorElement;
    expect(link.className).toBe("ui-dialog__trigger");
    expect(link.getAttribute("href")).toBe("/share");
    await clickWithoutNavigation(link);
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).not.toBeNull();
  });

  it("opens when the controlled open input becomes true", async () => {
    const fixture = TestBed.createComponent(ControlledHost);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector("[role='dialog']")).toBeNull();
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).not.toBeNull();
    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='dialog']")).toBeNull();
  });
});
