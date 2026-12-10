import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from "./menubar";

@Component({
  selector: "dz-menubar-test",
  imports: [
    Menubar,
    MenubarMenu,
    MenubarTrigger,
    MenubarContent,
    MenubarItem,
    MenubarSeparator,
    MenubarCheckboxItem,
    MenubarShortcut,
  ],
  template: `
    <dz-menubar>
      <dz-menubar-menu (onAction)="action.set($event.value)">
        <dz-menubar-trigger>File</dz-menubar-trigger>
        <dz-menubar-content>
          <dz-menubar-item value="new">
            New <dz-menubar-shortcut>⌘N</dz-menubar-shortcut>
          </dz-menubar-item>
          <dz-menubar-separator />
          <dz-menubar-checkbox-item value="word">Word count</dz-menubar-checkbox-item>
        </dz-menubar-content>
      </dz-menubar-menu>
      <dz-menubar-menu>
        <dz-menubar-trigger>Edit</dz-menubar-trigger>
        <dz-menubar-content>
          <dz-menubar-item value="undo">Undo</dz-menubar-item>
          <dz-menubar-item value="redo">Redo</dz-menubar-item>
        </dz-menubar-content>
      </dz-menubar-menu>
    </dz-menubar>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly action = signal("");
}

@Component({
  selector: "dz-menubar-check-test",
  imports: [Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarCheckboxItem],
  template: `
    <dz-menubar>
      <dz-menubar-menu (onCheckedChange)="checked.set($event.checked)">
        <dz-menubar-trigger>View</dz-menubar-trigger>
        <dz-menubar-content>
          <dz-menubar-checkbox-item value="ruler" [defaultChecked]="true">
            Show ruler
          </dz-menubar-checkbox-item>
        </dz-menubar-content>
      </dz-menubar-menu>
    </dz-menubar>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class CheckHost {
  readonly checked = signal<boolean | undefined>(undefined);
}

function trigger(element: HTMLElement, name: string) {
  const items = element.querySelectorAll("button.ui-menubar__trigger");
  return Array.from(items).find((item) => item.textContent?.trim() === name) as HTMLElement;
}

function contents(element: HTMLElement) {
  return Array.from(element.querySelectorAll(".ui-menubar__content")) as HTMLElement[];
}

describe("Menubar", () => {
  it("opens the first menu on press and renders its parts", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const bar = element.querySelector(".ui-menubar") as HTMLElement;
    expect(bar.getAttribute("role")).toBe("menubar");
    const file = trigger(element, "File");
    expect(file.className).toBe("ui-menubar__trigger");
    expect(file.getAttribute("aria-haspopup")).toBe("menu");
    await userEvent.click(file);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(contents(element)[0]!.hasAttribute("data-open")).toBe(true);
    });
    expect(element.querySelector(".ui-menubar__content")?.textContent).toContain("New");
  });

  it("moves to the next trigger with the arrow key and opens its menu", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    await userEvent.tab();
    const file = trigger(element, "File");
    expect(document.activeElement).toBe(file);
    await userEvent.keyboard("{ArrowRight}");
    await vi.waitFor(() => expect(document.activeElement).toBe(trigger(element, "Edit")));
    await userEvent.keyboard("{ArrowDown}");
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(contents(element)[1]!.hasAttribute("data-open")).toBe(true);
    });
    expect(element.querySelectorAll(".ui-menubar__content")[1]!.textContent).toContain("Undo");
  });

  it("switches open menus when another trigger is pressed", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    await userEvent.click(trigger(element, "File"));
    fixture.detectChanges();
    await userEvent.click(trigger(element, "Edit"));
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      const open = contents(element).filter((item) => item.hasAttribute("data-open"));
      expect(open).toHaveLength(1);
      expect(open[0]!.textContent).toContain("Undo");
    });
  });

  it("toggles a checkbox item and reports the change", async () => {
    const fixture = TestBed.createComponent(CheckHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    await userEvent.click(trigger(element, "View"));
    fixture.detectChanges();
    const item = await vi.waitFor(() => {
      fixture.detectChanges();
      const found = element.querySelector("[role='menuitemcheckbox']") as HTMLElement | null;
      expect(found).not.toBeNull();
      return found!;
    });
    expect(item.hasAttribute("data-checked")).toBe(true);
    await userEvent.click(item);
    fixture.detectChanges();
    expect(fixture.componentInstance.checked()).toBe(false);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector("[role='menuitemcheckbox']")?.hasAttribute("data-checked")).toBe(
        false,
      );
    });
  });
});
