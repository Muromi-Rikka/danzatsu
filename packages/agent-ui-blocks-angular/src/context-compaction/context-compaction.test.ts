import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ContextCompaction, type ContextEntry } from "./context-compaction";

const ENTRIES: ContextEntry[] = [
  { id: "sys", kind: "system", label: "System prompt", tokens: 3200 },
  {
    id: "tools",
    kind: "tools",
    label: "14 tools",
    tokens: 9800,
    apps: [
      { name: "github", path: "M12 .297a12 12 0 1 0 0 24 12 12 0 0 0 0-24" },
      { name: "linear", path: "M2.9 4.2 20 21.3" },
      { name: "vercel", path: "m12 1.6 12 20.8H0Z", color: "#ffffff" },
    ],
    total: 14,
  },
];

const FOLDED: ContextEntry[] = [
  {
    id: "sum",
    kind: "summary",
    label: "Cart fix, in short",
    tokens: 1200,
    before: 13_000,
    count: 2,
    replaces: ["sys", "tools"],
  },
];

interface MountOptions {
  entries?: ContextEntry[];
  limit?: number;
  compacting?: readonly string[];
  title?: string;
  onCompact?: () => void;
}

function mount(options: MountOptions = {}) {
  const fixture = TestBed.createComponent(ContextCompaction);
  fixture.componentRef.setInput("entries", options.entries ?? ENTRIES);
  fixture.componentRef.setInput("limit", options.limit ?? 200_000);
  if (options.title !== undefined) fixture.componentRef.setInput("title", options.title);
  if (options.compacting !== undefined) {
    fixture.componentRef.setInput("compacting", options.compacting);
  }
  if (options.onCompact) fixture.componentInstance.onCompact.subscribe(options.onCompact);
  fixture.detectChanges();
  return fixture;
}

const rowsOf = (element: HTMLElement) => [
  ...element.querySelectorAll<HTMLElement>(".ui-cpxc__row"),
];

describe("ContextCompaction", () => {
  it("measures the window as a meter and lists every entry", () => {
    const fixture = mount({ title: "Fix the cart total" });
    const element = fixture.nativeElement as HTMLElement;

    const meter = element.querySelector('[role="meter"]');
    expect(meter?.getAttribute("aria-valuenow")).toBe("13000");
    expect(meter?.getAttribute("aria-valuetext")).toBe("13K of 200K tokens");
    expect(rowsOf(element)).toHaveLength(2);
    expect(element.querySelector(".ui-cpxc__pct")?.textContent).toContain("7%");
    expect(element.querySelector(".ui-cpxc__meta-end")?.textContent).toContain(
      "187K left · compacts at 160K",
    );
  });

  it("draws every slice as wide as its share of the window", () => {
    const fixture = mount();
    const element = fixture.nativeElement as HTMLElement;

    const slices = [...element.querySelectorAll<HTMLElement>(".ui-cpxc__slice")];
    expect(slices.map((slice) => slice.style.width)).toEqual(["1.6%", "4.9%"]);
    expect(slices[0]?.style.getPropertyValue("--ui-cpxc-c")).toBe("var(--ui-cpxc-k-system)");
    const mark = element.querySelector<HTMLElement>(".ui-cpxc__mark-line");
    expect(mark?.style.left).toBe("80%");
  });

  it("turns the percentage amber once it passes the compaction mark", () => {
    const fixture = mount({ limit: 15_000 });
    const element = fixture.nativeElement as HTMLElement;

    const pct = element.querySelector(".ui-cpxc__pct");
    expect(pct?.hasAttribute("data-over")).toBe(true);
    expect(pct?.textContent).toContain("87%");
    expect(element.querySelector(".ui-cpxc__badge")?.getAttribute("data-tone")).toBe("warn");
  });

  it("marks the entries being compacted in the list and in the bar", () => {
    const fixture = mount({ compacting: ["tools"] });
    const element = fixture.nativeElement as HTMLElement;

    const toolRow = rowsOf(element)[1]!;
    expect(toolRow.hasAttribute("data-going")).toBe(true);
    const slices = [...element.querySelectorAll(".ui-cpxc__slice")];
    expect(slices[0]?.hasAttribute("data-going")).toBe(false);
    expect(slices[1]?.hasAttribute("data-going")).toBe(true);
    expect(element.querySelector(".ui-cpxc__badge")?.getAttribute("data-tone")).toBe("busy");
    expect(element.querySelector(".ui-cpxc__badge")?.textContent).toContain("Compacting 1");
    expect(toolRow.getAttribute("aria-label")).toContain("being compacted");
  });

  it("lights a row's slice when the row is pointed at", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const element = fixture.nativeElement as HTMLElement;

    await user.hover(rowsOf(element)[1]!);
    fixture.detectChanges();
    const slices = [...element.querySelectorAll(".ui-cpxc__slice")];
    expect(slices[1]?.hasAttribute("data-on")).toBe(true);
    expect(slices[0]?.hasAttribute("data-dim")).toBe(true);
  });

  it("walks the entries with the arrows, Home and End", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const element = fixture.nativeElement as HTMLElement;

    rowsOf(element)[0]!.focus();
    await user.keyboard("{ArrowDown}");
    expect(rowsOf(element)[1]).toHaveFocus();
    await user.keyboard("{Home}");
    expect(rowsOf(element)[0]).toHaveFocus();
    await user.keyboard("{End}");
    expect(rowsOf(element)[1]).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(rowsOf(element)[1]).toHaveFocus();
  });

  it("opens an apps card on click and closes it with Escape", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const element = fixture.nativeElement as HTMLElement;

    const toolRow = rowsOf(element)[1]!;
    expect(toolRow.getAttribute("aria-expanded")).toBe("false");
    await user.click(toolRow);
    fixture.detectChanges();
    expect(toolRow.getAttribute("aria-expanded")).toBe("true");

    const card = element.querySelector(".ui-cpxc__card")!;
    expect(card.textContent).toContain("github");
    expect(card.textContent).toContain("vercel");
    expect(card.textContent).toContain("and 11 more");
    expect(card.textContent).toContain("9.8K tokens");

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(toolRow.getAttribute("aria-expanded")).toBe("false");
    expect(element.querySelector(".ui-cpxc__card")).toBeNull();
  });

  it("keeps a card open with Enter and folds a summary in place", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const element = fixture.nativeElement as HTMLElement;

    rowsOf(element)[1]!.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(rowsOf(element)[1]).toHaveAttribute("aria-expanded", "true");

    fixture.componentRef.setInput("entries", FOLDED);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(rowsOf(element)[0]!.hasAttribute("data-fold")).toBe(true);
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector('[role="status"]')?.textContent).toContain(
        "Compacted 2 entries, 13K to 1.2K tokens",
      );
    });
    expect(rowsOf(element)[0]!.hasAttribute("data-fold")).toBe(false);
    expect(element.querySelector(".ui-cpxc__was")?.textContent).toContain("13K");
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(element.querySelector(".ui-cpxc__tokens")?.textContent).toContain("1.2K");
    });
  });

  it("compacts by hand from the foot", async () => {
    const user = userEvent.setup();
    const onCompact = vi.fn();
    const fixture = mount({ onCompact });
    const element = fixture.nativeElement as HTMLElement;

    const button = element.querySelector("button")!;
    expect(button.textContent?.trim()).toBe("Compact now");
    await user.click(button);
    expect(onCompact).toHaveBeenCalledOnce();
  });

  it("names every summary entry by what it held", () => {
    const fixture = mount({ entries: FOLDED });
    const element = fixture.nativeElement as HTMLElement;

    expect(rowsOf(element)[0]?.getAttribute("aria-label")).toBe(
      "Summary, Cart fix, in short, 1.2K tokens, was 13K",
    );
  });

  it("says Full and clamps the meter when the window is over its limit", () => {
    const fixture = mount({
      entries: [{ id: "big", kind: "user", label: "Big message", tokens: 200_000 }],
      limit: 150_000,
    });
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector(".ui-cpxc__meta-end")?.textContent).toContain("Full");
    expect(element.querySelector('[role="meter"]')?.getAttribute("aria-valuenow")).toBe("150000");
    const slice = element.querySelector<HTMLElement>(".ui-cpxc__slice");
    expect(slice?.style.width).toBe("100%");
  });

  it("says when nothing is in the window yet", () => {
    const fixture = mount({ entries: [] });
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector(".ui-cpxc__empty")).not.toBeNull();
    expect(element.querySelectorAll(".ui-cpxc__slice")).toHaveLength(0);
  });

  it("leaves out the foot when nothing listens for a compact", () => {
    const fixture = mount();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector(".ui-cpxc__foot")).toBeNull();
    expect(element.querySelector("button")).toBeNull();
  });

  it("falls back to a letter for an app without a glyph", () => {
    const fixture = mount({
      entries: [
        {
          id: "tools",
          kind: "tools",
          label: "Tools",
          tokens: 100,
          apps: [
            { name: "github", path: "M12 .297a12 12 0 1 0 0 24 12 12 0 0 0 0-24" },
            { name: "notion", tile: "N" },
          ],
        },
      ],
    });
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelectorAll(".ui-cpxc__app svg")).toHaveLength(1);
    expect(element.querySelector(".ui-cpxc__app-letter")?.textContent).toBe("N");
  });
});
