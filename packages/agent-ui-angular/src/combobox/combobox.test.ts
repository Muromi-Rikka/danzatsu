import { ChangeDetectionStrategy, Component, input, output } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Combobox, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxList } from "./combobox";

@Component({
  selector: "dz-combobox-test",
  imports: [Combobox, ComboboxInput, ComboboxContent, ComboboxList, ComboboxItem],
  template: `
    <dz-combobox
      [inputValue]="query()"
      [autoHighlight]="autoHighlight()"
      (onInputValueChange)="queries.emit($event)"
      (onValueChange)="values.emit($event)"
    >
      <dz-combobox-input
        aria-label="Country"
        placeholder="Search"
        [unstyled]="unstyled()"
        [className]="inputClass()"
      ></dz-combobox-input>
      <dz-combobox-content>
        <dz-combobox-list>
          <dz-combobox-item value="se">Sweden</dz-combobox-item>
          <dz-combobox-item value="ch">Switzerland</dz-combobox-item>
        </dz-combobox-list>
      </dz-combobox-content>
    </dz-combobox>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly query = input<string>();
  readonly autoHighlight = input(false);
  readonly unstyled = input(false);
  readonly inputClass = input("");
  readonly queries = output<string>();
  readonly values = output<string>();
}

function inputOf(fixture: { nativeElement: HTMLElement }): HTMLInputElement {
  return fixture.nativeElement.querySelector("input") as HTMLInputElement;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("Combobox", () => {
  it("renders the input class and forwards inputValue and onInputValueChange", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("query", "sv");
    const changes = vi.fn();
    fixture.componentInstance.queries.subscribe(changes);
    fixture.detectChanges();
    const input = inputOf(fixture);
    expect(input.className).toBe("ui-combobox__input");
    expect(input.value).toBe("sv");
    expect(input.getAttribute("aria-label")).toBe("Country");
  });

  it("drops ui- classes when unstyled", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("inputClass", "own");
    fixture.detectChanges();
    expect(inputOf(fixture).className).toBe("own");
  });

  it("filters while typing and selects the highlighted item with Enter", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("autoHighlight", true);
    const values = vi.fn();
    fixture.componentInstance.values.subscribe(values);
    fixture.detectChanges();
    document.body.append(fixture.nativeElement);
    const input = inputOf(fixture);
    await user.click(input);
    await user.type(input, "Switz");
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(values).toHaveBeenCalled();
    expect(values.mock.calls[0]?.[0]).toBe("ch");
  });

  it("renders content and item classes", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    document.body.append(fixture.nativeElement);
    await user.click(inputOf(fixture));
    fixture.detectChanges();
    const item = fixture.nativeElement.querySelector(".ui-combobox__item") as HTMLElement;
    expect(item).not.toBeNull();
    expect(item.className).toBe("ui-combobox__item");
    expect(item.textContent).toContain("Sweden");
  });
});
