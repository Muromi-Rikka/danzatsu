import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ModelPicker, type ModelPickerProps, type PickerModel } from "./model-picker";

const models: PickerModel[] = [
  {
    id: "opus",
    name: "Opus 5.5",
    description: "Hardest problems",
    speed: 2,
    quality: 5,
    cost: 5,
    latencyMs: 2100,
    pricePerM: 25,
  },
  {
    id: "sonnet",
    name: "Sonnet 5.5",
    description: "Everyday work",
    speed: 4,
    quality: 4,
    cost: 3,
    latencyMs: 900,
    pricePerM: 15,
  },
  { id: "auto", name: "Auto", description: "Picks per message" },
];

function mount(overrides: Partial<ModelPickerProps> = {}): ComponentFixture<ModelPicker> {
  const props: Partial<ModelPickerProps> = {
    models,
    defaultValue: "sonnet",
    defaultOpen: true,
    ...overrides,
  };
  const fixture = TestBed.createComponent(ModelPicker);
  for (const [name, value] of Object.entries(props)) {
    if (value !== undefined) fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

const settle = (fixture: ComponentFixture<ModelPicker>): void => {
  fixture.detectChanges();
  fixture.detectChanges();
};

const option = (fixture: ComponentFixture<ModelPicker>, name: string): HTMLElement => {
  const found = [...fixture.nativeElement.querySelectorAll('[role="option"]')].find(
    (element) => (element as HTMLElement).getAttribute("aria-label") === name,
  );
  if (!found) throw new Error(`option not found: ${name}`);
  return found as HTMLElement;
};

const text = (element: Element | null): string => element?.textContent ?? "";

describe("ModelPicker", () => {
  it("renders the trigger with the selected model", () => {
    const fixture = mount({ defaultOpen: false });
    const trigger = fixture.nativeElement.querySelector(".ui-mdpc__trigger") as HTMLElement;
    expect(trigger.getAttribute("aria-label")).toContain("Sonnet 5.5");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(fixture.nativeElement.querySelector(".ui-mdpc__pop")?.hasAttribute("inert")).toBe(true);
  });

  it("lists the models with meters and marks the selected one", () => {
    const fixture = mount();
    const list = fixture.nativeElement.querySelector('[role="listbox"]');
    expect(list.getAttribute("aria-label")).toBe("Model");
    expect(
      option(fixture, "Opus 5.5, Hardest problems. Speed 2, quality 5, cost 5 of 5").getAttribute(
        "aria-selected",
      ),
    ).toBe("false");
    expect(
      option(fixture, "Sonnet 5.5, Everyday work. Speed 4, quality 4, cost 3 of 5").getAttribute(
        "aria-selected",
      ),
    ).toBe("true");
    expect(fixture.nativeElement.querySelectorAll(".ui-mdpc__seg[data-on]").length).toBe(23);
    const varies = [...fixture.nativeElement.querySelectorAll(".ui-mdpc__varies")];
    expect(varies.length).toBe(1);
    expect(text(varies[0]).trim()).toBe("Varies");
  });

  it("lights the row and points the list on the storyboard's synthetic pointerover", () => {
    const fixture = mount();
    const list = fixture.nativeElement.querySelector(".ui-mdpc__list") as HTMLElement;
    const row = option(fixture, "Sonnet 5.5, Everyday work. Speed 4, quality 4, cost 3 of 5");
    row.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    settle(fixture);
    expect(row.hasAttribute("data-active")).toBe(true);
    expect(list.hasAttribute("data-pointing")).toBe(true);
    row.dispatchEvent(
      new PointerEvent("pointerout", {
        bubbles: true,
        pointerType: "mouse",
        relatedTarget: fixture.nativeElement.querySelector(".ui-mdpc__settings"),
      }),
    );
    settle(fixture);
    expect(list.hasAttribute("data-pointing")).toBe(false);
  });

  it("picks a model with the pointer and announces the change", async () => {
    const user = userEvent.setup();
    const onModelChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onChange.subscribe(onModelChange);
    await user.click(
      option(fixture, "Opus 5.5, Hardest problems. Speed 2, quality 5, cost 5 of 5"),
    );
    settle(fixture);
    expect(onModelChange).toHaveBeenCalledWith("opus");
    expect(
      fixture.nativeElement.querySelector(".ui-mdpc__trigger").getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("remakes the name swap when the model changes so the entry animation replays", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const item = (): HTMLElement | null =>
      fixture.nativeElement.querySelector(".ui-mdpc__name .ui-mdpc__swap-item:not([data-out])");
    const before = item();
    await user.click(
      option(fixture, "Opus 5.5, Hardest problems. Speed 2, quality 5, cost 5 of 5"),
    );
    settle(fixture);
    const after = item();
    expect(after).not.toBe(before);
    expect(after?.textContent).toBe("Opus 5.5");
    expect(
      fixture.nativeElement.querySelector(".ui-mdpc__name .ui-mdpc__swap-item[data-out]")
        ?.textContent,
    ).toBe("Sonnet 5.5");
  });

  it("mounts a fresh check on the picked option so its entry animation replays", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const selectedCheck = '.ui-mdpc__option[aria-selected="true"] .ui-mdpc__check';
    const before = fixture.nativeElement.querySelector(selectedCheck);
    await user.click(
      option(fixture, "Opus 5.5, Hardest problems. Speed 2, quality 5, cost 5 of 5"),
    );
    settle(fixture);
    const after = fixture.nativeElement.querySelector(selectedCheck);
    expect(after).not.toBe(before);
    expect(fixture.nativeElement.querySelectorAll(".ui-mdpc__check").length).toBe(1);
    expect(
      option(fixture, "Sonnet 5.5, Everyday work. Speed 4, quality 4, cost 3 of 5").querySelector(
        ".ui-mdpc__check",
      ),
    ).toBeNull();
  });

  it("moves through the listbox with the keyboard", async () => {
    const user = userEvent.setup();
    const onModelChange = vi.fn();
    const fixture = mount({ defaultOpen: false });
    fixture.componentInstance.onChange.subscribe(onModelChange);
    const trigger = fixture.nativeElement.querySelector(".ui-mdpc__trigger") as HTMLElement;
    await user.click(trigger);
    settle(fixture);
    const list = fixture.nativeElement.querySelector('[role="listbox"]') as HTMLElement;
    list.focus();
    await user.keyboard("{ArrowDown}");
    settle(fixture);
    expect(list.getAttribute("aria-activedescendant")).toContain("opt-2");
    await user.keyboard("{Enter}");
    settle(fixture);
    expect(onModelChange).toHaveBeenCalledWith("auto");
  });

  it("toggles extended thinking and unfolds the effort control", async () => {
    const user = userEvent.setup();
    const onThinkingChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onThinkingChange.subscribe(onThinkingChange);
    const thinking = fixture.nativeElement.querySelectorAll('[role="switch"]')[0] as HTMLElement;
    expect(thinking.getAttribute("aria-checked")).toBe("false");
    await user.click(thinking);
    settle(fixture);
    expect(onThinkingChange).toHaveBeenCalledWith(true);
    expect(thinking.getAttribute("aria-checked")).toBe("true");
    const effortGroup = fixture.nativeElement.querySelector('[role="radiogroup"]') as HTMLElement;
    expect(effortGroup).not.toBeNull();
    expect(effortGroup.getAttribute("aria-labelledby")).toBe(
      fixture.nativeElement.querySelector(".ui-mdpc__effort-label").getAttribute("id"),
    );
    const high = [...fixture.nativeElement.querySelectorAll('[role="radio"]')].find(
      (element) => text(element).trim() === "High",
    ) as HTMLElement;
    expect(high.getAttribute("aria-checked")).toBe("false");
    await user.click(high);
    settle(fixture);
    expect(high.getAttribute("aria-checked")).toBe("true");
  });

  it("toggles web search and shows its caption on hover", async () => {
    const user = userEvent.setup();
    const onWebSearchChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onWebSearchChange.subscribe(onWebSearchChange);
    const search = fixture.nativeElement.querySelectorAll('[role="switch"]')[1] as HTMLElement;
    expect(search.getAttribute("aria-checked")).toBe("false");
    await user.click(search);
    settle(fixture);
    expect(onWebSearchChange).toHaveBeenCalledWith(true);
    expect(search.getAttribute("aria-checked")).toBe("true");
    search.dispatchEvent(
      new PointerEvent("pointerenter", { bubbles: false, pointerType: "mouse" }),
    );
    settle(fixture);
    expect(text(fixture.nativeElement.querySelector(".ui-mdpc__caption"))).toContain(
      "Looks things up on the web when it helps",
    );
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const list = fixture.nativeElement.querySelector('[role="listbox"]') as HTMLElement;
    list.focus();
    await user.keyboard("{Escape}");
    settle(fixture);
    const trigger = fixture.nativeElement.querySelector(".ui-mdpc__trigger") as HTMLElement;
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(trigger);
  });

  it("describes the selected model's latency and price in the foot", () => {
    const fixture = mount({ defaultThinking: true, defaultEffort: "high" });
    const caption = text(fixture.nativeElement.querySelector(".ui-mdpc__caption"));
    expect(caption).toContain("first token");
    expect(caption).toContain("/ M tokens");
  });

  it("shows the empty state without models", () => {
    const fixture = mount({ models: [] });
    const empty = fixture.nativeElement.querySelector(".ui-mdpc__empty");
    expect(text(empty).trim()).toBe("No models available");
    expect(
      fixture.nativeElement.querySelector(".ui-mdpc__trigger").getAttribute("aria-label"),
    ).toBe("Model: none");
  });

  it("keeps a controlled open prop closed until the parent changes it", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const fixture = mount({ open: false });
    fixture.componentInstance.onOpenChange.subscribe(onOpenChange);
    await user.click(fixture.nativeElement.querySelector(".ui-mdpc__trigger"));
    settle(fixture);
    expect(onOpenChange).toHaveBeenCalledWith(true);
    expect(
      fixture.nativeElement.querySelector(".ui-mdpc__trigger").getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("keeps a controlled value and reports the picked id", async () => {
    const user = userEvent.setup();
    const onModelChange = vi.fn();
    const fixture = mount({ value: "opus" });
    fixture.componentInstance.onChange.subscribe(onModelChange);
    await user.click(option(fixture, "Auto, Picks per message"));
    settle(fixture);
    expect(onModelChange).toHaveBeenCalledWith("auto");
    expect(
      fixture.nativeElement.querySelector(".ui-mdpc__trigger").getAttribute("aria-label"),
    ).toBe("Model: Opus 5.5");
  });
});
