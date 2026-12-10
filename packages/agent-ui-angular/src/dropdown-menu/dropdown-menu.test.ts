import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./dropdown-menu";

const flush = async (fixture: ComponentFixture<unknown>) => {
  await fixture.whenStable();
  fixture.detectChanges();
};

const key = (target: HTMLElement, value: string) => {
  target.dispatchEvent(new KeyboardEvent("keydown", { key: value, bubbles: true }));
};

@Component({
  selector: "dz-dropdown-menu-test",
  imports: [
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubTrigger,
    DropdownMenuSubContent,
  ],
  template: `
    <dz-dropdown-menu (onAction)="action.set($event)">
      <dz-dropdown-menu-trigger>Actions</dz-dropdown-menu-trigger>
      <dz-dropdown-menu-content>
        <dz-dropdown-menu-label>File</dz-dropdown-menu-label>
        <dz-dropdown-menu-item value="rename">Rename</dz-dropdown-menu-item>
        <dz-dropdown-menu-item value="duplicate">Duplicate</dz-dropdown-menu-item>
        <dz-dropdown-menu-separator></dz-dropdown-menu-separator>
        <dz-dropdown-menu-sub>
          <dz-dropdown-menu-sub-trigger>More</dz-dropdown-menu-sub-trigger>
          <dz-dropdown-menu-sub-content>
            <dz-dropdown-menu-item value="archive">Archive</dz-dropdown-menu-item>
          </dz-dropdown-menu-sub-content>
        </dz-dropdown-menu-sub>
      </dz-dropdown-menu-content>
    </dz-dropdown-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly action = signal<{ value?: string } | undefined>(undefined);
}

@Component({
  selector: "dz-dropdown-menu-checkbox-test",
  imports: [DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuCheckboxItem],
  template: `
    <dz-dropdown-menu (onCheckedChange)="checked.set($event)">
      <dz-dropdown-menu-trigger>View</dz-dropdown-menu-trigger>
      <dz-dropdown-menu-content>
        <dz-dropdown-menu-checkbox-item value="ruler" [defaultChecked]="true">
          Show ruler
        </dz-dropdown-menu-checkbox-item>
      </dz-dropdown-menu-content>
    </dz-dropdown-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class CheckboxHost {
  readonly checked = signal<{ checked?: boolean } | boolean | undefined>(undefined);
}

@Component({
  selector: "dz-dropdown-menu-radio-test",
  imports: [
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
  ],
  template: `
    <dz-dropdown-menu (onValueChange)="value.set($event)">
      <dz-dropdown-menu-trigger>Layout</dz-dropdown-menu-trigger>
      <dz-dropdown-menu-content>
        <dz-dropdown-menu-radio-group defaultValue="grid">
          <dz-dropdown-menu-radio-item value="grid" [closeOnSelect]="true"
            >Grid</dz-dropdown-menu-radio-item
          >
          <dz-dropdown-menu-radio-item value="list" [closeOnSelect]="true"
            >List</dz-dropdown-menu-radio-item
          >
        </dz-dropdown-menu-radio-group>
      </dz-dropdown-menu-content>
    </dz-dropdown-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class RadioHost {
  readonly value = signal<{ value?: string } | string | undefined>(undefined);
}

@Component({
  selector: "dz-dropdown-menu-unstyled-test",
  imports: [DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem],
  template: `
    <dz-dropdown-menu>
      <dz-dropdown-menu-trigger>Plain</dz-dropdown-menu-trigger>
      <dz-dropdown-menu-content [unstyled]="true" className="own">
        <dz-dropdown-menu-item [unstyled]="true">Nothing added</dz-dropdown-menu-item>
      </dz-dropdown-menu-content>
    </dz-dropdown-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class UnstyledHost {}

describe("DropdownMenu", () => {
  it("opens on press with menu ARIA and its parts", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector("button") as HTMLButtonElement;
    expect(trigger.classList.contains("ui-dropdown-menu__trigger")).toBe(true);
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    await userEvent.click(trigger);
    await flush(fixture);
    const menu = fixture.nativeElement.querySelector("[role='menu']") as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.classList.contains("ui-dropdown-menu__content")).toBe(true);
    expect(
      fixture.nativeElement.querySelector(".ui-dropdown-menu__item")?.textContent?.trim(),
    ).toBe("Rename");
    expect(fixture.nativeElement.querySelector(".ui-dropdown-menu__label")?.textContent).toBe(
      "File",
    );
    expect(fixture.nativeElement.querySelector("[role='menuitem']")?.textContent?.trim()).toBe(
      "Rename",
    );
  });

  it("cycles arrow keys through the items and runs the selected action", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await userEvent.click(fixture.nativeElement.querySelector("button"));
    await flush(fixture);
    const menu = fixture.nativeElement.querySelector("[role='menu']") as HTMLElement;
    key(menu, "ArrowDown");
    await flush(fixture);
    const rename = Array.from(fixture.nativeElement.querySelectorAll("[role='menuitem']")).find(
      (el) => (el as HTMLElement).textContent?.trim() === "Rename",
    ) as HTMLElement;
    expect(rename.hasAttribute("data-highlighted")).toBe(true);
    key(menu, "ArrowDown");
    await flush(fixture);
    const duplicate = Array.from(fixture.nativeElement.querySelectorAll("[role='menuitem']")).find(
      (el) => (el as HTMLElement).textContent?.trim() === "Duplicate",
    ) as HTMLElement;
    expect(duplicate.hasAttribute("data-highlighted")).toBe(true);
    key(menu, "Enter");
    await flush(fixture);
    expect(fixture.componentInstance.action()?.value).toBe("duplicate");
    expect(fixture.nativeElement.querySelector("[role='menu']")).toBeNull();
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector("button") as HTMLButtonElement;
    await userEvent.click(trigger);
    await flush(fixture);
    await userEvent.keyboard("{Escape}");
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='menu']")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("opens a submenu and shows its item", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    await userEvent.click(fixture.nativeElement.querySelector("button"));
    await flush(fixture);
    expect(fixture.nativeElement.textContent).not.toContain("Archive");
    await userEvent.click(fixture.nativeElement.querySelector("dz-dropdown-menu-sub-trigger"));
    await flush(fixture);
    const archive = Array.from(fixture.nativeElement.querySelectorAll("[role='menuitem']")).find(
      (el) => (el as HTMLElement).textContent?.trim() === "Archive",
    ) as HTMLElement;
    expect(fixture.nativeElement.textContent).toContain("Archive");
    expect(archive.classList.contains("ui-dropdown-menu__item")).toBe(true);
  });

  it("toggles a checkbox item and reports the change", async () => {
    const fixture = TestBed.createComponent(CheckboxHost);
    fixture.detectChanges();
    await userEvent.click(fixture.nativeElement.querySelector("button"));
    await flush(fixture);
    const item = fixture.nativeElement.querySelector("[role='menuitemcheckbox']") as HTMLElement;
    expect(item.hasAttribute("data-checked")).toBe(true);
    await userEvent.click(item);
    await flush(fixture);
    expect((fixture.componentInstance.checked() as { checked?: boolean }).checked).toBe(false);
    const after = fixture.nativeElement.querySelector("[role='menuitemcheckbox']") as HTMLElement;
    expect(after.hasAttribute("data-checked")).toBe(false);
  });

  it("chooses a radio item in its group", async () => {
    const fixture = TestBed.createComponent(RadioHost);
    fixture.detectChanges();
    await userEvent.click(fixture.nativeElement.querySelector("button"));
    await flush(fixture);
    const grid = fixture.nativeElement.querySelector("[role='menuitemradio']") as HTMLElement;
    expect(grid.hasAttribute("data-checked")).toBe(true);
    const list = Array.from(fixture.nativeElement.querySelectorAll("[role='menuitemradio']")).find(
      (el) => (el as HTMLElement).textContent?.trim() === "List",
    ) as HTMLElement;
    await userEvent.click(list);
    await flush(fixture);
    expect((fixture.componentInstance.value() as { value?: string }).value).toBe("list");
    expect(fixture.nativeElement.querySelector("[role='menu']")).toBeNull();
    await userEvent.click(fixture.nativeElement.querySelector("button"));
    await flush(fixture);
    const reopened = Array.from(
      fixture.nativeElement.querySelectorAll("[role='menuitemradio']"),
    ).find((el) => (el as HTMLElement).textContent?.trim() === "List") as HTMLElement;
    expect(reopened.hasAttribute("data-checked")).toBe(true);
  });

  it("drops ui- classes and data attributes when an item is unstyled", async () => {
    const fixture = TestBed.createComponent(UnstyledHost);
    fixture.detectChanges();
    await userEvent.click(fixture.nativeElement.querySelector("button"));
    await flush(fixture);
    const menu = fixture.nativeElement.querySelector("[role='menu']") as HTMLElement;
    expect(menu.className).toBe("own");
    const item = fixture.nativeElement.querySelector("[role='menuitem']") as HTMLElement;
    expect(item.className).toBe("");
    expect(item.hasAttribute("data-variant")).toBe(false);
  });
});
