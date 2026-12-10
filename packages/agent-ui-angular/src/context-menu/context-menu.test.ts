import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "./context-menu";

const flush = async (fixture: ComponentFixture<unknown>) => {
  await fixture.whenStable();
  fixture.detectChanges();
};

const rightClick = (target: HTMLElement) => {
  target.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: 40, clientY: 40 }));
};

@Component({
  selector: "dz-context-menu-test",
  imports: [
    ContextMenu,
    ContextMenuTrigger,
    ContextMenuContent,
    ContextMenuItem,
    ContextMenuSeparator,
    ContextMenuSub,
    ContextMenuSubTrigger,
    ContextMenuSubContent,
  ],
  template: `
    <dz-context-menu>
      <dz-context-menu-trigger>
        <div>Right-click here</div>
      </dz-context-menu-trigger>
      <dz-context-menu-content>
        <dz-context-menu-item value="copy">Copy</dz-context-menu-item>
        <dz-context-menu-item value="paste">Paste</dz-context-menu-item>
        <dz-context-menu-separator></dz-context-menu-separator>
        <dz-context-menu-sub>
          <dz-context-menu-sub-trigger>Share</dz-context-menu-sub-trigger>
          <dz-context-menu-sub-content>
            <dz-context-menu-item value="email">Email</dz-context-menu-item>
          </dz-context-menu-sub-content>
        </dz-context-menu-sub>
      </dz-context-menu-content>
    </dz-context-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {}

@Component({
  selector: "dz-context-menu-checkbox-test",
  imports: [ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuCheckboxItem],
  template: `
    <dz-context-menu (onCheckedChange)="checked.set($event)">
      <dz-context-menu-trigger>Area</dz-context-menu-trigger>
      <dz-context-menu-content>
        <dz-context-menu-checkbox-item value="grid" [defaultChecked]="true">
          Show grid
        </dz-context-menu-checkbox-item>
      </dz-context-menu-content>
    </dz-context-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class CheckboxHost {
  readonly checked = signal<{ checked: boolean } | undefined>(undefined);
}

@Component({
  selector: "dz-context-menu-unstyled-test",
  imports: [ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem],
  template: `
    <dz-context-menu>
      <dz-context-menu-trigger>Area</dz-context-menu-trigger>
      <dz-context-menu-content>
        <dz-context-menu-item [unstyled]="true">Plain</dz-context-menu-item>
      </dz-context-menu-content>
    </dz-context-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class UnstyledHost {}

describe("ContextMenu", () => {
  it("opens at the pointer on a right-click and keeps its parts", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const area = fixture.nativeElement.querySelector(".ui-context-menu__trigger") as HTMLElement;
    expect(area.className).toBe("ui-context-menu__trigger");
    rightClick(fixture.nativeElement.querySelector("dz-context-menu-trigger div"));
    await flush(fixture);
    const menu = fixture.nativeElement.querySelector("[role='menu']") as HTMLElement;
    expect(menu).not.toBeNull();
    expect(menu.className).toBe("ui-context-menu__content");
    const copy = fixture.nativeElement.querySelector(".ui-context-menu__item") as HTMLElement;
    expect(copy.className).toBe("ui-context-menu__item");
    expect(copy.textContent).toBe("Copy");
    await userEvent.keyboard("{Escape}");
    await flush(fixture);
    expect(fixture.nativeElement.querySelector("[role='menu']")).toBeNull();
  });

  it("exposes menu state on the context area while open", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const area = fixture.nativeElement.querySelector(".ui-context-menu__trigger") as HTMLElement;
    expect(area.hasAttribute("data-open")).toBe(false);
    rightClick(fixture.nativeElement.querySelector("dz-context-menu-trigger div"));
    await flush(fixture);
    const menu = fixture.nativeElement.querySelector("[role='menu']") as HTMLElement;
    expect(menu.hasAttribute("data-open")).toBe(true);
    expect(area.hasAttribute("data-open")).toBe(true);
  });

  it("opens a submenu and shows its item", async () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    rightClick(fixture.nativeElement.querySelector("dz-context-menu-trigger div"));
    await flush(fixture);
    expect(fixture.nativeElement.textContent).not.toContain("Email");
    await userEvent.click(fixture.nativeElement.querySelector("dz-context-menu-sub-trigger"));
    await flush(fixture);
    expect(fixture.nativeElement.textContent).toContain("Email");
    const email = Array.from(fixture.nativeElement.querySelectorAll(".ui-context-menu__item")).find(
      (el) => (el as HTMLElement).textContent?.trim() === "Email",
    ) as HTMLElement;
    expect(email.classList.contains("ui-context-menu__item")).toBe(true);
  });

  it("toggles a checkbox item through the menu behavior", async () => {
    const fixture = TestBed.createComponent(CheckboxHost);
    fixture.detectChanges();
    rightClick(fixture.nativeElement.querySelector(".ui-context-menu__trigger") as HTMLElement);
    await flush(fixture);
    const item = fixture.nativeElement.querySelector("[role='menuitemcheckbox']") as HTMLElement;
    expect(item.hasAttribute("data-checked")).toBe(true);
    await userEvent.click(item);
    await flush(fixture);
    expect(fixture.componentInstance.checked()?.checked).toBe(false);
    expect(
      (
        fixture.nativeElement.querySelector("[role='menuitemcheckbox']") as HTMLElement
      ).hasAttribute("data-checked"),
    ).toBe(false);
  });

  it("drops ui- classes when the item is unstyled", async () => {
    const fixture = TestBed.createComponent(UnstyledHost);
    fixture.detectChanges();
    rightClick(fixture.nativeElement.querySelector(".ui-context-menu__trigger") as HTMLElement);
    await flush(fixture);
    const item = fixture.nativeElement.querySelector("[role='menuitem']") as HTMLElement;
    expect(item.className).toBe("");
    expect(item.hasAttribute("data-variant")).toBe(false);
  });
});
