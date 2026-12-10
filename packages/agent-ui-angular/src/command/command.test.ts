import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "./command";

const flush = async (fixture: ComponentFixture<unknown>) => {
  await fixture.whenStable();
  fixture.detectChanges();
};

@Component({
  selector: "dz-command-test",
  imports: [Command, CommandInput, CommandList, CommandItem, CommandShortcut],
  template: `
    <dz-command>
      <dz-command-input ariaLabel="Search"></dz-command-input>
      <dz-command-list>
        <dz-command-item value="install">Install</dz-command-item>
        <dz-command-shortcut>⌘I</dz-command-shortcut>
      </dz-command-list>
    </dz-command>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {}

@Component({
  selector: "dz-command-unstyled-test",
  imports: [Command, CommandInput],
  template: `
    <dz-command [unstyled]="true" className="own">
      <dz-command-input
        ariaLabel="Search"
        [unstyled]="true"
        className="input-own"
      ></dz-command-input>
    </dz-command>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class UnstyledHost {}

@Component({
  selector: "dz-command-action-test",
  imports: [Command, CommandInput, CommandList, CommandItem, CommandEmpty],
  template: `
    <dz-command autoHighlight (onAction)="action.set($event)">
      <dz-command-input ariaLabel="Search" placeholder="Type a command"></dz-command-input>
      <dz-command-list>
        <dz-command-item value="install">Install dependencies</dz-command-item>
        <dz-command-item value="build">Build project</dz-command-item>
      </dz-command-list>
      <dz-command-empty>No results.</dz-command-empty>
    </dz-command>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ActionHost {
  readonly action = signal<{ value: string } | undefined>(undefined);
}

@Component({
  selector: "dz-command-arrow-test",
  imports: [Command, CommandInput, CommandList, CommandItem],
  template: `
    <dz-command (onAction)="action.set($event)">
      <dz-command-input ariaLabel="Search"></dz-command-input>
      <dz-command-list>
        <dz-command-item value="install">Install dependencies</dz-command-item>
        <dz-command-item value="build">Build project</dz-command-item>
      </dz-command-list>
    </dz-command>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ArrowHost {
  readonly action = signal<{ value: string } | undefined>(undefined);
}

@Component({
  selector: "dz-command-dialog-test",
  imports: [CommandDialog, CommandInput, CommandList, CommandItem, CommandGroup],
  template: `
    <dz-command-dialog [defaultOpen]="open()">
      <dz-command-input ariaLabel="Search"></dz-command-input>
      <dz-command-list>
        <dz-command-group>
          <dz-command-item value="install">Install</dz-command-item>
        </dz-command-group>
      </dz-command-list>
    </dz-command-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class DialogHost {
  readonly open = input(false);
}

describe("Command", () => {
  it("renders the root, input, list and item classes", () => {
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-command")).not.toBeNull();
    expect(element.querySelector(".ui-command__list")).not.toBeNull();
    const item = element.querySelector(".ui-command__item") as HTMLElement;
    expect(item.className).toBe("ui-command__item");
    expect(item.getAttribute("role")).toBe("option");
    expect(item.textContent).toBe("Install");
    const input = element.querySelector("input") as HTMLInputElement;
    expect(input.getAttribute("aria-label")).toBe("Search");
    expect(input.getAttribute("role")).toBe("combobox");
    expect(input.className).toBe("ui-command__input");
  });

  it("drops ui- classes when unstyled", () => {
    const fixture = TestBed.createComponent(UnstyledHost);
    fixture.detectChanges();
    const root = fixture.nativeElement.querySelector(".own") as HTMLElement;
    expect(root.className).toBe("own");
    const input = fixture.nativeElement.querySelector("input") as HTMLInputElement;
    expect(input.className).toBe("input-own");
  });

  it("filters commands and runs the highlighted one with Enter", async () => {
    const fixture = TestBed.createComponent(ActionHost);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector("input") as HTMLInputElement;
    await userEvent.click(input);
    await userEvent.type(input, "install");
    await flush(fixture);
    await userEvent.keyboard("{Enter}");
    await flush(fixture);
    expect(fixture.componentInstance.action()?.value).toBe("install");
  });

  it("moves the highlight with arrow keys and runs it", async () => {
    const fixture = TestBed.createComponent(ArrowHost);
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector("input") as HTMLInputElement;
    await userEvent.click(input);
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    await flush(fixture);
    expect(fixture.componentInstance.action()).toBeDefined();
    expect(fixture.componentInstance.action()?.value).toBe("install");
  });

  it("renders CommandDialog inside the dialog behavior", async () => {
    const fixture = TestBed.createComponent(DialogHost);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-command__dialog")).toBeNull();
    expect(fixture.nativeElement.querySelector("input")).toBeNull();
    await userEvent.keyboard("{Escape}");
    await flush(fixture);
    expect(fixture.nativeElement.querySelector(".ui-command__dialog")).toBeNull();
  });

  it("renders the projected command inside the dialog behavior", async () => {
    const fixture = TestBed.createComponent(DialogHost);
    fixture.componentRef.setInput("open", true);
    fixture.detectChanges();
    await flush(fixture);
    const content = fixture.nativeElement.querySelector(".ui-command__dialog") as HTMLElement;
    expect(content).not.toBeNull();
    expect(fixture.nativeElement.querySelector(".ui-command__dialog-title")?.textContent).toBe(
      "Command Palette",
    );
    expect(
      fixture.nativeElement.querySelector(".ui-command__dialog-description")?.textContent,
    ).toBe("Search for a command to run...");
    expect(fixture.nativeElement.querySelector(".ui-command__dialog-close")).not.toBeNull();
    const input = fixture.nativeElement.querySelector("input") as HTMLInputElement;
    expect(input.getAttribute("aria-label")).toBe("Search");
    expect(fixture.nativeElement.querySelector(".ui-command__item")?.textContent).toBe("Install");
    await userEvent.keyboard("{Escape}");
    await flush(fixture);
    expect(fixture.nativeElement.querySelector(".ui-command__dialog")).toBeNull();
  });
});
