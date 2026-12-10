import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./sheet";

@Component({
  selector: "dz-sheet-test",
  imports: [
    Sheet,
    SheetClose,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
  ],
  template: `
    <dz-sheet [side]="side()">
      <dz-sheet-trigger>Open sheet</dz-sheet-trigger>
      <dz-sheet-content [side]="side()" [unstyled]="unstyled()" [className]="rootClass()">
        <dz-sheet-header>
          <dz-sheet-title>Edit profile</dz-sheet-title>
          <dz-sheet-description>Make the changes and save.</dz-sheet-description>
        </dz-sheet-header>
        <dz-sheet-footer>
          <dz-sheet-close>Done</dz-sheet-close>
        </dz-sheet-footer>
      </dz-sheet-content>
    </dz-sheet>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly side = input<"left" | "right">("right");
  readonly unstyled = input(false);
  readonly rootClass = input("own");
}

function create(inputs: Record<string, unknown> = {}): ComponentFixture<TestHost> {
  const fixture = TestBed.createComponent(TestHost);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

function trigger(fixture: ComponentFixture<TestHost>): HTMLButtonElement {
  return fixture.nativeElement.querySelector("button") as HTMLButtonElement;
}

function dialog(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[role="dialog"]');
}

describe("Sheet", () => {
  it("opens from the trigger with the right side by default", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const open = trigger(fixture);
    expect(open.className).toBe("ui-sheet__trigger");
    await user.click(open);
    fixture.detectChanges();
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    expect([...dialog()!.classList].sort()).toEqual(["own", "ui-sheet__content"]);
    expect(dialog()!.getAttribute("data-side")).toBe("right");
    expect(document.querySelector(".ui-sheet__title")!.textContent).toBe("Edit profile");
    expect(document.querySelector(".ui-sheet__description")!.textContent).toBe(
      "Make the changes and save.",
    );
    expect(document.querySelector(".ui-sheet__close")!.textContent).toBe("Done");
  });

  it("slides from the left when the side is set", async () => {
    const user = userEvent.setup();
    const fixture = create({ side: "left" });
    await user.click(trigger(fixture));
    fixture.detectChanges();
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    expect(dialog()!.getAttribute("data-side")).toBe("left");
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const open = trigger(fixture);
    await user.click(open);
    fixture.detectChanges();
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    await user.type(dialog()!, "{Escape}");
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(dialog()).toBeNull();
    });
    await vi.waitFor(() => expect(document.activeElement).toBe(open));
  });

  it("renders the header, title, description, footer and close classes", async () => {
    const user = userEvent.setup();
    const fixture = create();
    await user.click(trigger(fixture));
    fixture.detectChanges();
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    expect(document.querySelector(".ui-sheet__title")?.textContent).toContain("Edit profile");
    expect(document.querySelector(".ui-sheet__description")).not.toBeNull();
    expect(document.querySelector(".ui-sheet__footer")).not.toBeNull();
    expect(document.querySelector(".ui-sheet__close")?.textContent).toContain("Done");
  });

  it("drops ui- classes when the content is unstyled", async () => {
    const user = userEvent.setup();
    const fixture = create({ unstyled: true });
    await user.click(trigger(fixture));
    fixture.detectChanges();
    await vi.waitFor(() => expect(dialog()).not.toBeNull());
    expect(dialog()!.className).toBe("own");
  });
});
