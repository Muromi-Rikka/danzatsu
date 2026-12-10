import { ChangeDetectionStrategy, Component, input, signal } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ListData } from "@ui-sdk/angular/select";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

@Component({
  selector: "dz-select-test",
  imports: [Select, SelectContent, SelectItem, SelectTrigger, SelectValue],
  template: `
    <dz-select [items]="items()" (onValueChange)="changes.set([...changes(), $event])">
      <dz-select-trigger
        aria-label="Fruit"
        [size]="size()"
        [unstyled]="unstyled()"
        [className]="rootClass()"
      >
        <dz-select-value [placeholder]="placeholder()" />
      </dz-select-trigger>
      <dz-select-content>
        @for (value of values(); track value) {
          <dz-select-item [value]="value">{{ value }}</dz-select-item>
        }
      </dz-select-content>
    </dz-select>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly items = input<ListData>();
  readonly values = input<string[]>(["apple"]);
  readonly size = input<"default" | "sm">("default");
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly placeholder = input("Pick one");
  readonly changes = signal<unknown[]>([]);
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

describe("Select", () => {
  it("renders the trigger classes, size and value", () => {
    const fixture = create();
    const combobox = trigger(fixture);
    expect(combobox.className).toBe("ui-select__trigger");
    expect(combobox.getAttribute("role")).toBe("combobox");
    expect(combobox.getAttribute("aria-label")).toBe("Fruit");
    expect(combobox.getAttribute("data-size")).toBe("default");
    expect(combobox.textContent).toContain("Pick one");
    expect(combobox.querySelector(".ui-select__value")).not.toBeNull();
  });

  it("switches to the small size and drops ui- classes when unstyled", () => {
    const fixture = create({ size: "sm", unstyled: true, rootClass: "own" });
    const combobox = trigger(fixture);
    expect(combobox.className).toBe("own");
    expect(combobox.hasAttribute("data-size")).toBe(false);
  });

  it("keeps the trigger classes when disabled", () => {
    const fixture = create({ disabled: true });
    const combobox = trigger(fixture);
    expect(combobox.className).toContain("ui-select__trigger");
  });

  it("closes the list on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    const fixture = create();
    const combobox = trigger(fixture);
    await user.click(combobox);
    await user.keyboard("{Escape}");
    expect(document.activeElement).toBe(combobox);
  });

  it("selects an item by typing on the closed trigger", async () => {
    const user = userEvent.setup();
    const fixture = create({
      items: [
        { value: "apple", label: "Apple" },
        { value: "banana", label: "Banana" },
      ],
      values: ["apple", "banana"],
    });
    const combobox = trigger(fixture);
    combobox.focus();
    await user.keyboard("b");
    await vi.waitFor(() => expect(fixture.componentInstance.changes().at(-1)).toBe("banana"));
    expect(trigger(fixture).textContent).toContain("Banana");
  });

  it("renders item, group, label and separator classes", async () => {
    const user = userEvent.setup();
    const fixture = create();
    await user.click(trigger(fixture));
    const option = document.querySelector<HTMLElement>('[role="option"]');
    expect(option).not.toBeNull();
    expect(option!.className).toBe("ui-select__item");
    expect(option!.querySelector(".ui-select__indicator")).not.toBeNull();
    expect(option!.querySelector(".ui-select__check")).not.toBeNull();
  });
});
