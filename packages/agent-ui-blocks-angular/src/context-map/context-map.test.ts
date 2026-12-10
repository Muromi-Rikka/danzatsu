import { Component, TemplateRef, ViewChild } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ContextMap, type ContextBlock } from "./context-map";

@Component({
  selector: "dz-cmpc-icon-host",
  template: `<ng-template #diamond><span>◇</span></ng-template>`,
})
class IconHost {
  @ViewChild("diamond", { read: TemplateRef, static: true })
  readonly diamond!: TemplateRef<unknown>;
}

async function flush(fixture: ComponentFixture<unknown>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
}

const BLOCKS: ContextBlock[] = [
  { id: "system", label: "System prompt", kind: "system", tokens: 6200 },
  { id: "tools", label: "Tool definitions", kind: "tools", tokens: 14_800 },
  {
    id: "spec",
    label: "checkout.spec.ts",
    kind: "file",
    tokens: 8200,
    detail: "Read at 0:09",
    items: [{ label: "useCart" }, { label: "renderWithCart" }],
  },
  { id: "chat", label: "Chat", kind: "chat", tokens: 41_000 },
  { id: "run", label: "Test run · 20×", kind: "result", tokens: 22_400 },
];

beforeEach(() => {
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    right: 680,
    bottom: 280,
    width: 680,
    height: 280,
    toJSON: () => ({}),
  });
});

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<ContextMap> {
  const fixture = TestBed.createComponent(ContextMap);
  fixture.componentRef.setInput("blocks", BLOCKS);
  fixture.componentRef.setInput("limit", 200_000);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<ContextMap>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function tiles(fixture: ComponentFixture<ContextMap>): HTMLElement[] {
  return [...root(fixture).querySelectorAll<HTMLElement>('[role="listitem"]')];
}

function tile(fixture: ComponentFixture<ContextMap>, name: RegExp): HTMLElement {
  const found = tiles(fixture).find((entry) => name.test(entry.getAttribute("aria-label") ?? ""));
  if (!found) throw new Error(`missing tile ${name}`);
  return found;
}

describe("ContextMap", () => {
  it("lists every block and the free space", () => {
    const fixture = mount({ model: "Opus 5.5" });
    const host = root(fixture);

    const list = host.querySelector('[role="list"]');
    expect(list).not.toBeNull();
    expect(list?.getAttribute("aria-labelledby")).toBeTruthy();
    expect(host.querySelector("#" + list?.getAttribute("aria-labelledby"))?.textContent).toBe(
      "Context",
    );
    expect(tile(fixture, /Chat, Chat – 41k tokens/)).toBeTruthy();
    expect(tile(fixture, /Free – 107k tokens/)).toBeTruthy();
    expect(host.querySelector(".ui-cmpc__sum")?.textContent).toBe("92.6k / 200k46%");
    expect(
      host.textContent?.includes("Not compacted yet – once it is, compare before and after here."),
    ).toBe(true);
  });

  it("squares the tiles by token share inside the measured area", () => {
    const fixture = mount({
      blocks: [
        { id: "system", label: "System prompt", kind: "system", tokens: 6200 },
        { id: "tools", label: "Tool definitions", kind: "tools", tokens: 14_800 },
        { id: "memory", label: "Project memory", kind: "memory", tokens: 9400 },
      ],
    });
    fixture.detectChanges();

    const entries = tiles(fixture);
    expect(entries).toHaveLength(4);
    const box = (index: number) => {
      const element = entries[index];
      if (!element) throw new Error("missing tile");
      const read = (name: string) => Number.parseFloat(element.style.getPropertyValue(name));
      return { x: read("--x"), y: read("--y"), w: read("--w"), h: read("--h") };
    };
    expect(box(0).x).toBe(3);
    expect(box(0).y).toBe(3);
    expect(box(0).w).toBeCloseTo(102.448, 4);
    expect(box(0).h).toBeCloseTo(55.8816, 4);
    expect(box(1).y).toBeCloseTo(58.8816, 4);
    expect(box(2).y).toBeCloseTo(192.2763, 4);
    expect(box(3).x).toBeCloseTo(105.448, 4);
    expect(box(3).y).toBe(3);
    expect(box(3).w).toBeCloseTo(571.552, 4);
    expect(box(3).h).toBe(274);
    expect(entries.at(-1)).toHaveAttribute("data-kind", "free");
  });

  it("shows the block card on hover and pins it on click", async () => {
    const user = userEvent.setup();
    const selected: Array<ContextBlock | null> = [];
    const iconHost = TestBed.createComponent(IconHost);
    const diamond = iconHost.componentInstance.diamond;
    const fixture = mount({
      blocks: BLOCKS.map((block) =>
        block.id === "spec"
          ? {
              ...block,
              items: [{ label: "useCart", icon: diamond }, { label: "renderWithCart" }],
            }
          : block,
      ),
    });
    fixture.componentInstance.onSelect.subscribe((block) => selected.push(block));
    const host = root(fixture);

    const spec = tile(fixture, /checkout.spec.ts, File – 8.2k tokens/);
    spec.dispatchEvent(new Event("mouseenter"));
    fixture.detectChanges();
    const tooltip = host.querySelector('[role="tooltip"]');
    expect(tooltip?.textContent).toContain("Read at 0:09");
    expect(tooltip?.textContent).toContain("useCart");
    expect(host.querySelector(".ui-cmpc__logo")?.textContent).toBe("◇");
    host.querySelector<HTMLElement>(".ui-cmpc__area")!.dispatchEvent(new Event("mouseleave"));
    fixture.detectChanges();
    expect(host.querySelector('[role="tooltip"]')).toBeNull();

    await user.click(spec);
    fixture.detectChanges();
    expect(selected.at(-1)).toEqual(expect.objectContaining({ id: "spec" }));
    expect(spec).toHaveAttribute("data-pinned");
    expect(tile(fixture, /Chat, Chat/)).toHaveAttribute("data-dim");
    host.querySelector<HTMLElement>(".ui-cmpc__area")!.dispatchEvent(new Event("mouseleave"));
    fixture.detectChanges();
    expect(host.querySelector('[role="tooltip"]')?.textContent).toContain("checkout.spec.ts");

    await user.click(spec);
    fixture.detectChanges();
    expect(selected.at(-1)).toEqual(expect.objectContaining({ id: "spec" }));
    expect(spec).not.toHaveAttribute("data-pinned");
  });

  it("lets a pinned tile go with Escape", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const host = root(fixture);

    const chat = tile(fixture, /Chat, Chat/);
    await user.click(chat);
    fixture.detectChanges();
    expect(chat).toHaveAttribute("data-pinned");
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(chat).not.toHaveAttribute("data-pinned");
    host.querySelector<HTMLElement>(".ui-cmpc__area")!.dispatchEvent(new Event("mouseleave"));
    fixture.detectChanges();
    expect(host.querySelector(".ui-cmpc__tip")).toBeNull();
  });

  it("treats the free space as unselecting", async () => {
    const user = userEvent.setup();
    const selected: Array<ContextBlock | null> = [];
    const fixture = mount();
    fixture.componentInstance.onSelect.subscribe((block) => selected.push(block));

    await user.click(tile(fixture, /Free – 107k tokens/));
    fixture.detectChanges();
    expect(selected.at(-1)).toBeNull();
  });

  it("fills the window: high over 80%, full at the limit", () => {
    const fixture = mount({ limit: 100_000 });
    expect(root(fixture).querySelector(".ui-cmpc__pct")).toHaveAttribute("data-level", "high");
    fixture.componentRef.setInput("limit", 90_000);
    fixture.detectChanges();
    expect(root(fixture).querySelector(".ui-cmpc__pct")).toHaveAttribute("data-level", "full");
    expect(root(fixture).querySelector(".ui-cmpc__pct")?.textContent).toBe("103%");
  });

  it("switches between the compaction sides and marks each block's fate", async () => {
    const user = userEvent.setup();
    const before: ContextBlock[] = [
      ...BLOCKS,
      { id: "old", label: "Older turns", kind: "chat", tokens: 58_000 },
    ];
    const blocks: ContextBlock[] = [
      { id: "system", label: "System prompt", kind: "system", tokens: 6200 },
      { id: "summary", label: "Summary", kind: "summary", tokens: 4200 },
    ];
    const fixture = mount({
      blocks,
      status: "Compacting",
      compaction: { before, summarized: ["chat", "old"], dropped: ["run"], summary: "summary" },
    });
    const host = root(fixture);

    expect(host.querySelector('[role="group"][aria-label="Compaction"]')).not.toBeNull();
    expect(host.textContent).toContain("Compacting");
    expect(host.querySelector(".ui-cmpc__status .ui-cmpc__spin")).not.toBeNull();

    await user.click(findButton(host, "Before"));
    fixture.detectChanges();
    const beforeButton = findButton(host, "Before");
    expect(beforeButton).toHaveAttribute("aria-pressed", "true");
    expect(tile(fixture, /Chat, Chat – 41k tokens/)).toHaveAttribute("data-fate", "summarized");
    expect(tile(fixture, /Test run · 20×, Tool result – 22.4k tokens/)).toHaveAttribute(
      "data-fate",
      "dropped",
    );
    expect(host.querySelector(".ui-cmpc__badge")).not.toBeNull();
    expect(host.querySelector(".ui-cmpc__fates")?.textContent).toContain("2 summarized");
    expect(host.querySelector(".ui-cmpc__fates")?.textContent).toContain("1 dropped");

    await user.click(findButton(host, "After"));
    fixture.detectChanges();
    expect(tile(fixture, /Summary, Summary – 4.2k tokens/)).toHaveAttribute("data-fate", "summary");
    expect(host.querySelector(".ui-cmpc__fates")?.textContent).toContain("into 4.2k");
    expect(host.querySelector(".ui-cmpc__roll-out")).not.toBeNull();
  });

  it("opens the agent menu and reports the chosen agent", async () => {
    const user = userEvent.setup();
    const changed: string[] = [];
    const agents = [
      { id: "planner", name: "Planner", limit: 128_000, model: "Sonnet" },
      { id: "coder", name: "Coder", limit: 1_000_000, model: "Opus" },
    ];
    const fixture = mount({ agent: "planner", agents });
    fixture.componentInstance.onAgentChange.subscribe((next) => changed.push(next));
    const host = root(fixture);

    const trigger = findButton(host, "Planner");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(host.querySelector(".ui-cmpc__sum")?.textContent).toBe("92.6k / 128k72%");

    await user.click(trigger);
    await flush(fixture);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const options = [...document.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    expect(options).toHaveLength(2);
    expect(options[0]).toHaveAttribute("aria-checked", "true");

    await user.click(options[1]!);
    await flush(fixture);
    expect(changed.at(-1)).toBe("coder");
    expect(document.querySelector('[role="menu"]')).toBeNull();
  });

  it("switches the limit when the chosen agent changes", () => {
    const agents = [
      { id: "planner", name: "Planner", limit: 128_000, model: "Sonnet" },
      { id: "coder", name: "Coder", limit: 1_000_000, model: "Opus" },
    ];
    const fixture = mount({ agent: "planner", agents });
    fixture.componentRef.setInput("agent", "coder");
    fixture.detectChanges();
    expect(findButton(root(fixture), "Coder").textContent).toContain("Coder");
    expect(root(fixture).querySelector(".ui-cmpc__sum")?.textContent).toBe("92.6k / 1M9%");
  });

  it("closes the agent menu with Escape", async () => {
    const user = userEvent.setup();
    const fixture = mount({ agents: [{ id: "planner", name: "Planner" }] });
    const trigger = findButton(root(fixture), "Planner");
    await user.click(trigger);
    await flush(fixture);
    expect(document.querySelector('[role="menu"]')).not.toBeNull();
    await user.keyboard("{Escape}");
    await flush(fixture);
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });
});

function findButton(host: HTMLElement, text: string): HTMLButtonElement {
  const button = [...host.querySelectorAll<HTMLButtonElement>("button")].find((entry) =>
    entry.textContent?.includes(text),
  );
  if (!button) throw new Error(`missing button ${text}`);
  return button;
}
