import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ContextWindow, type ContextPart } from "./context-window";

const PARTS: ContextPart[] = [
  { id: "system", label: "System prompt", tokens: 4200, locked: true },
  { id: "tools", label: "Tools", tokens: 12_800 },
  {
    id: "files",
    label: "Files",
    items: [
      { id: "schema", label: "schema.prisma", tokens: 9400 },
      { id: "billing", label: "billing.ts", tokens: 21_300 },
    ],
  },
  { id: "chat", label: "Conversation", tokens: 108_600, compact: 0.3 },
];

const LIMIT = 200_000;

function root(fixture: ComponentFixture<ContextWindow>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<ContextWindow> {
  const fixture = TestBed.createComponent(ContextWindow);
  fixture.componentRef.setInput("parts", PARTS);
  fixture.componentRef.setInput("limit", LIMIT);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function part(fixture: ComponentFixture<ContextWindow>, label: string): HTMLElement {
  const found = [...root(fixture).querySelectorAll<HTMLElement>(".ui-cwc__part")].find(
    (node) => node.querySelector(".ui-cwc__label-text")?.textContent === label,
  );
  if (!found) throw new Error(`No part labelled ${label}`);
  return found;
}

function mainButton(fixture: ComponentFixture<ContextWindow>, label: string): HTMLButtonElement {
  const button = part(fixture, label).querySelector<HTMLButtonElement>(".ui-cwc__main");
  if (!button) throw new Error(`No button for ${label}`);
  return button;
}

function currentSwap(node: ParentNode): string {
  const items = [...node.querySelectorAll<HTMLElement>(".ui-cwc__swap-item")];
  const current = items.find((item) => !item.hasAttribute("data-out"));
  return current?.textContent?.trim() ?? "";
}

function labelled(fixture: ComponentFixture<ContextWindow>, label: string): HTMLElement | null {
  return (
    [...root(fixture).querySelectorAll<HTMLElement>(".ui-cwc__item-label")].find(
      (node) => node.textContent === label,
    ) ?? null
  );
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ContextWindow", () => {
  it("names the group, reads the window out and opens a part from the keyboard", async () => {
    const user = userEvent.setup();
    const fixture = mount({ model: "claude-sonnet-5-5" });
    const group = root(fixture).querySelector('[role="group"]')!;

    expect(group).toHaveAttribute("aria-labelledby");
    expect(
      root(fixture).querySelector(`#${group.getAttribute("aria-labelledby")}`),
    ).toHaveTextContent("Context window");
    expect(root(fixture).querySelector(".ui-cwc__sr")?.textContent).toContain(
      "of 200K tokens used, 78 percent",
    );
    expect(root(fixture).querySelector(".ui-cwc__pill")?.textContent).toBe("78%");
    expect(root(fixture).querySelector(".ui-cwc__model")?.textContent).toContain(
      "claude-sonnet-5-5",
    );

    const files = mainButton(fixture, "Files");
    expect(files).toHaveAttribute("aria-expanded", "false");
    const fold = root(fixture).querySelector(`#${files.getAttribute("aria-controls")}`);
    expect(fold).toHaveAttribute("inert");

    files.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();

    expect(files).toHaveAttribute("aria-expanded", "true");
    expect(fold).not.toHaveAttribute("inert");
    expect(root(fixture).querySelector('[aria-label="Remove schema.prisma"]')).not.toBeNull();
    expect(root(fixture).querySelector('[aria-label="Remove billing.ts"]')).not.toBeNull();
  });

  it("closes an open part with Space", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const files = mainButton(fixture, "Files");
    files.focus();

    await user.keyboard("{ }");
    fixture.detectChanges();
    expect(files).toHaveAttribute("aria-expanded", "true");
    [...root(fixture).querySelectorAll<HTMLElement>(".ui-cwc__fold--item")].forEach((node) =>
      expect(node).toHaveAttribute("data-open"),
    );

    await user.keyboard("{ }");
    fixture.detectChanges();
    expect(files).toHaveAttribute("aria-expanded", "false");
  });

  it("removes an item inside the card and folds it away first", async () => {
    const user = userEvent.setup();
    const fixture = mount();

    await user.click(mainButton(fixture, "Files"));
    fixture.detectChanges();
    await user.click(root(fixture).querySelector<HTMLElement>('[aria-label="Remove billing.ts"]')!);

    expect(labelled(fixture, "billing.ts")).not.toBeNull();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(labelled(fixture, "billing.ts")).toBeNull();
    });
  });

  it("hands removals to onRemoveItem instead of changing itself", async () => {
    const onRemoveItem = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onRemoveItem.subscribe(onRemoveItem);

    await userEvent.setup().click(mainButton(fixture, "Files"));
    fixture.detectChanges();
    await userEvent
      .setup()
      .click(root(fixture).querySelector<HTMLElement>('[aria-label="Remove schema.prisma"]')!);

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(onRemoveItem).toHaveBeenCalledWith({ partId: "files", itemId: "schema" });
    });
    expect(labelled(fixture, "schema.prisma")).not.toBeNull();
    expect(part(fixture, "Files").querySelector(".ui-cwc__value")?.textContent).toBe("30.7K");
  });

  it("shows the empty state once every item of a part is gone", async () => {
    const fixture = mount({
      parts: [
        { id: "files", label: "Files", items: [{ id: "one", label: "one.ts", tokens: 1200 }] },
      ],
    });
    const user = userEvent.setup();

    await user.click(mainButton(fixture, "Files"));
    fixture.detectChanges();
    expect(labelled(fixture, "one.ts")).not.toBeNull();

    await user.click(root(fixture).querySelector<HTMLElement>('[aria-label="Remove one.ts"]')!);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root(fixture).querySelector(".ui-cwc__empty")?.textContent).toBe("Nothing attached");
    });
  });

  it("shimmers while compacting, then marks the button done", async () => {
    const onCompact = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onCompact.subscribe(onCompact);
    const user = userEvent.setup();

    const button = root(fixture).querySelector<HTMLButtonElement>(
      '[aria-label="Compact Conversation"]',
    )!;
    await user.click(button);
    fixture.detectChanges();
    fixture.detectChanges();

    expect(onCompact).toHaveBeenCalledWith("chat");
    expect(button).toHaveAttribute("data-busy");
    expect(button).toBeDisabled();
    expect(button.querySelector(".ui-cwc__spinner")).not.toBeNull();
    expect(currentSwap(root(fixture).querySelector(".ui-cwc__caption")!)).toBe("Compacting…");

    await vi.waitFor(
      () => {
        fixture.detectChanges();
        const done = root(fixture).querySelector<HTMLButtonElement>(
          '[aria-label="Conversation is compacted"]',
        );
        expect(done).not.toBeNull();
        expect(done).toHaveAttribute("data-done");
        expect(done).toHaveTextContent("Compacted");
        expect(done).toBeDisabled();
      },
      { timeout: 3000 },
    );
  });

  it("shrinks the compacted part on its own without onCompact", async () => {
    const fixture = mount();
    const user = userEvent.setup();

    await user.click(
      root(fixture).querySelector<HTMLElement>('[aria-label="Compact Conversation"]')!,
    );
    const value = part(fixture, "Conversation").querySelector(".ui-cwc__value");
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        expect(value?.textContent).toBe("32.6K");
      },
      { timeout: 3000 },
    );
  });

  it("lights a part and its cells while hovered", async () => {
    const user = userEvent.setup();
    const fixture = mount();

    const tools = part(fixture, "Tools");
    expect(tools).not.toBeNull();
    await user.hover(tools.querySelector(".ui-cwc__label-text")!);
    fixture.detectChanges();

    expect(tools).toHaveAttribute("data-hot");
    expect(part(fixture, "System prompt")).toHaveAttribute("data-dim");
    const field = root(fixture).querySelector(".ui-cwc__field");
    expect(field).toHaveAttribute("data-hot");
    expect(field?.querySelectorAll("[data-on]").length).toBeGreaterThan(0);
    expect(tools.querySelector(".ui-cwc__value")?.textContent).toBe("12.8K");
  });

  it("turns the pill and the tray warm near the limit and full at the top", () => {
    const fixture = mount({ parts: [{ id: "chat", label: "Chat", tokens: 170_000 }] });
    const group = root(fixture).querySelector(".ui-cwc");
    expect(group).toHaveAttribute("data-level", "warn");
    expect(currentSwap(root(fixture).querySelector(".ui-cwc__caption")!)).toBe("30K left");

    fixture.componentRef.setInput("parts", [{ id: "chat", label: "Chat", tokens: 196_000 }]);
    fixture.detectChanges();
    fixture.detectChanges();
    expect(group).toHaveAttribute("data-level", "full");
    expect(currentSwap(root(fixture).querySelector(".ui-cwc__caption")!)).toContain(
      "Window is full",
    );
  });

  it("runs the action from the tray", async () => {
    const onClick = vi.fn();
    const fixture = mount({ action: { label: "New chat", onClick } });
    const user = userEvent.setup();

    await user.click(root(fixture).querySelector<HTMLElement>('[title="New chat"]')!);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("offers compaction only where the part allows it", () => {
    const fixture = mount();
    expect(part(fixture, "System prompt").querySelector(".ui-cwc__compact")).toBeNull();
    expect(part(fixture, "Tools").querySelector(".ui-cwc__compact")).toBeNull();
    expect(part(fixture, "Conversation").querySelector(".ui-cwc__compact")).not.toBeNull();
  });

  it("draws one cell per slot in the requested column layout", () => {
    const fixture = mount({ cells: 12, columns: 6 });
    const field = root(fixture).querySelector<HTMLElement>(".ui-cwc__field")!;

    expect(field.querySelectorAll(".ui-cwc__cell").length).toBe(12);
    expect(field.getAttribute("style")).toContain("--ui-cwc-cols: 6");
    expect(field.getAttribute("style")).toContain("--ui-cwc-cols-narrow: 8");
  });

  it("fades out the caption that was showing, not an older one", () => {
    const fixture = mount({ parts: [{ id: "chat", label: "Chat", tokens: 170_000 }] });
    fixture.detectChanges();

    fixture.componentRef.setInput("parts", [{ id: "chat", label: "Chat", tokens: 172_000 }]);
    fixture.detectChanges();
    fixture.detectChanges();

    fixture.componentRef.setInput("parts", [{ id: "chat", label: "Chat", tokens: 196_000 }]);
    fixture.detectChanges();
    fixture.detectChanges();

    const out = root(fixture).querySelector(".ui-cwc__swap-item[data-out]");
    expect(out?.textContent?.trim()).toBe("28K left");
  });
});
