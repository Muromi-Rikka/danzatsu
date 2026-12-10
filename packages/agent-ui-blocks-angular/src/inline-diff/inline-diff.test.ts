import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { InlineDiff, diffWords } from "./inline-diff";

const ORIGINAL = "The report is available now and covers the quarter.";
const SUGGESTED = "The report is live now and covers the quarter.";

function create(inputs: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(InlineDiff);
  fixture.componentRef.setInput("original", ORIGINAL);
  fixture.componentRef.setInput("suggested", SUGGESTED);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  return fixture;
}

describe("diffWords", () => {
  it("keeps unchanged words and groups one replacement", () => {
    expect(diffWords(ORIGINAL, SUGGESTED)).toEqual([
      { type: "equal", text: "The report is " },
      { type: "change", remove: "available", insert: "live" },
      { type: "equal", text: " now and covers the quarter." },
    ]);
  });

  it("returns a single equal run for identical text", () => {
    expect(diffWords("same text", "same text")).toEqual([{ type: "equal", text: "same text" }]);
  });
});

describe("InlineDiff", () => {
  it("labels every pending change and reports the original words on change", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(text: string) => void>();
    const fixture = create({ label: "Suggested" });
    fixture.componentInstance.onChange.subscribe(onChange);
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain("Suggested");
    const change = host.querySelector<HTMLElement>(".ui-dfc__chg");
    expect(change?.getAttribute("role")).toBe("button");
    expect(change?.getAttribute("aria-label")).toContain(
      "Suggestion 1 of 1: replace “available” with “live”",
    );
    expect(host.textContent).toContain("suggestion");

    await user.click(host.querySelector<HTMLElement>(".ui-dfc__btn--primary")!);
    fixture.detectChanges();
    expect(onChange).toHaveBeenCalledWith(SUGGESTED);
  });

  it("accepts with Y, rejects with N and calls onDone with the final text", async () => {
    const user = userEvent.setup();
    const onDone = vi.fn<(text: string) => void>();
    const fixture = create({
      original: "one two three",
      suggested: "one too three",
    });
    fixture.componentInstance.onDone.subscribe(onDone);
    const host = fixture.nativeElement as HTMLElement;
    const change = host.querySelector<HTMLElement>(".ui-dfc__chg")!;
    change.focus();
    fixture.detectChanges();
    await user.keyboard("y");
    fixture.detectChanges();
    expect(onDone).toHaveBeenCalledWith("one too three");
    expect(host.querySelector(".ui-dfc__count--done")).not.toBeNull();
  });

  it("rejecting keeps the original words and settles the del", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn<(text: string) => void>();
    const fixture = create({ original: "one two three", suggested: "one too three" });
    fixture.componentInstance.onChange.subscribe(onChange);
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-dfc__chg")!);
    fixture.detectChanges();
    await user.click(host.querySelector<HTMLElement>('[aria-label="Reject suggestion"]')!);
    fixture.detectChanges();
    expect(onChange).toHaveBeenLastCalledWith("one two three");
  });

  it("undoes the last decision and re-opens the change", async () => {
    const user = userEvent.setup();
    const fixture = create({ original: "one two three", suggested: "one too three" });
    const host = fixture.nativeElement as HTMLElement;
    const change = host.querySelector<HTMLElement>(".ui-dfc__chg")!;
    change.focus();
    fixture.detectChanges();
    await user.keyboard("y");
    fixture.detectChanges();
    expect(host.querySelector(".ui-dfc__chg")?.getAttribute("role")).toBeNull();
    const undoButton = [...host.querySelectorAll<HTMLElement>("button")].find(
      (button) => button.textContent?.trim() === "Undo",
    );
    await user.click(undoButton!);
    fixture.detectChanges();
    expect(host.querySelector(".ui-dfc__chg")?.getAttribute("role")).toBe("button");
  });

  it("shows the popover while highlighted and hides it on Escape", async () => {
    const user = userEvent.setup();
    const fixture = create({ original: "one two three", suggested: "one too three" });
    const host = fixture.nativeElement as HTMLElement;
    await user.click(host.querySelector<HTMLElement>(".ui-dfc__chg")!);
    fixture.detectChanges();
    const drawer = host.querySelector<HTMLElement>(".ui-dfc__pop")!;
    expect(drawer.getAttribute("data-open")).toBe("true");
    expect(drawer.getAttribute("aria-hidden")).toBeNull();

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(drawer.getAttribute("data-open")).toBeNull();
    expect(drawer.getAttribute("aria-hidden")).toBe("true");
    expect(host.querySelector(".ui-dfc__chg")).not.toBeNull();
  });
});

describe("InlineDiff handle", () => {
  it("drives highlight and decisions by change ordinal, and resets", () => {
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.highlight(0);
    fixture.detectChanges();
    expect(host.querySelector<HTMLElement>(".ui-dfc__pop")?.getAttribute("data-open")).toBe("true");

    fixture.componentInstance.acceptAll();
    fixture.detectChanges();
    expect(host.querySelector(".ui-dfc__count--done")).not.toBeNull();

    fixture.componentInstance.reset();
    fixture.detectChanges();
    expect(host.querySelector(".ui-dfc__chg")).not.toBeNull();
    expect(host.textContent).toContain("suggestion");
  });

  it("undoes an accept-all through the handle in one step", () => {
    const fixture = create();
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.acceptAll();
    fixture.detectChanges();
    expect(host.querySelector(".ui-dfc__count--done")).not.toBeNull();

    fixture.componentInstance.undo();
    fixture.detectChanges();
    expect(host.querySelector(".ui-dfc__chg")).not.toBeNull();
  });

  it("accepts and rejects by change ordinal", () => {
    const fixture = create({
      changes: [
        { type: "equal", text: "A " },
        { type: "change", remove: "bad", insert: "good" },
        { type: "equal", text: " B " },
        { type: "change", remove: "slow", insert: "fast" },
      ],
    });
    const host = fixture.nativeElement as HTMLElement;
    fixture.componentInstance.accept(0);
    fixture.detectChanges();
    expect(host.querySelectorAll(".ui-dfc__chg")[0]?.getAttribute("data-state")).toBe("accepted");

    fixture.componentInstance.reject(1);
    fixture.detectChanges();
    expect(host.querySelectorAll(".ui-dfc__chg")[1]?.getAttribute("data-state")).toBe("rejected");
  });
});

describe("InlineDiff popover placement", () => {
  const box = (left: number, top: number, width: number, height: number): DOMRect =>
    ({
      x: left,
      y: top,
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
      toJSON: () => undefined,
    }) as DOMRect;

  it("re-anchors the drawer every time the highlighted change moves", () => {
    const fixture = create({ original: "aa bb cc dd", suggested: "aa XX cc YY" });
    const host = fixture.nativeElement as HTMLElement;
    const card = host.querySelector<HTMLElement>(".ui-dfc__card")!;
    const changes = [...host.querySelectorAll<HTMLElement>(".ui-dfc__chg")];
    const drawer = host.querySelector<HTMLElement>(".ui-dfc__pop")!;
    expect(changes).toHaveLength(2);

    card.getBoundingClientRect = () => box(0, 0, 320, 200);
    changes.forEach((change, index) => {
      change.getBoundingClientRect = () => box(20 + index * 80, 40, 36, 20);
    });
    Object.defineProperty(drawer, "offsetWidth", { configurable: true, value: 24 });
    Object.defineProperty(drawer, "offsetHeight", { configurable: true, value: 28 });

    fixture.componentInstance.highlight(0);
    fixture.detectChanges();
    fixture.detectChanges();
    expect(drawer.style.left).toBe("26px");

    fixture.componentInstance.highlight(1);
    fixture.detectChanges();
    fixture.detectChanges();
    expect(drawer.style.left).toBe("106px");
  });
});
