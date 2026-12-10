import { Component, TemplateRef, ViewChild } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CitedAnswer, type CitedSegment, type CitedSource } from "./cited-answer";

@Component({
  selector: "dz-cac-icon-host",
  template: `<ng-template #icon><img src="/missing-favicon.png" /></ng-template>`,
})
class IconHost {
  @ViewChild("icon", { read: TemplateRef, static: true }) readonly icon!: TemplateRef<unknown>;
}

const sources: CitedSource[] = [
  {
    id: "caching",
    site: "Tokenwise",
    title: "Prompt caching, explained",
    url: "https://tokenwise.dev/blog/prompt-caching",
    date: "Sep 18, 2026",
    quote:
      "A cached prefix is read instead of recomputed, cutting time to first token by up to 80%.",
    highlight: ["80%"],
  },
  { id: "prompts", site: "Latency Notes", title: "Designing cache-friendly prompts" },
];

const segments: CitedSegment[] = [
  {
    text: "The biggest win is prompt caching: providers reuse the processed start of your prompt.",
    cite: ["caching"],
  },
  { text: " It only works while that start stays identical.", cite: ["prompts", "caching"] },
  {
    text: "For repeated questions, add a semantic cache in front of the model.",
    cite: ["prompts"],
    paragraph: true,
  },
  { text: " Stream the rest so people see the first words early." },
];

function mount(overrides: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(CitedAnswer);
  fixture.componentRef.setInput("segments", segments);
  fixture.componentRef.setInput("sources", sources);
  fixture.componentRef.setInput("pagesRead", 12);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function chip(fixture: { nativeElement: HTMLElement }, id: string): HTMLButtonElement {
  return fixture.nativeElement.querySelector(
    `.ui-cac__chip[data-source="${id}"]`,
  ) as HTMLButtonElement;
}

describe("CitedAnswer", () => {
  it("renders the answer with inline markers, paragraphs and the head meta", () => {
    const fixture = mount();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector("[role='group'][aria-label='Answer with sources']")).not.toBeNull();
    expect(root.querySelectorAll(".ui-cac__marker").length).toBe(4);
    expect(root.textContent).toContain("2 sources");
    expect(root.textContent).toContain("12 pages read");
    expect(root.querySelector(".ui-cac__caption")?.textContent ?? "").toContain(
      "3 of 4 sentences backed by a source",
    );
    expect(root.textContent).toContain("The biggest win is prompt caching");
  });

  it("marks the quoted phrase inside the preview", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.click(chip(fixture, "caching"));
    fixture.detectChanges();
    const mark = [...fixture.nativeElement.querySelectorAll("mark")].find(
      (element: HTMLElement) => element.textContent === "80%",
    ) as HTMLElement;
    expect(mark.tagName).toBe("MARK");
    expect(fixture.nativeElement.textContent).toContain("tokenwise.dev");
    expect(fixture.nativeElement.textContent).toContain("Sep 18, 2026");
    expect(chip(fixture, "caching").getAttribute("aria-expanded")).toBe("true");
  });

  it("lights the cited sentences while the preview is open", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.click(chip(fixture, "caching"));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll(".ui-cac__seg[data-hl]").length).toBe(2);
  });

  it("closes the preview with Escape and refocuses the chip", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.click(chip(fixture, "caching"));
    fixture.detectChanges();
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(chip(fixture, "caching").getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(chip(fixture, "caching"));
  });

  it("reports the copied quote", async () => {
    const user = userEvent.setup();
    const fixture = mount({ defaultOpen: "caching" });
    await user.click(
      fixture.nativeElement.querySelector("button[aria-label='Copy quote']") as HTMLButtonElement,
    );
    fixture.detectChanges();
    const current = fixture.nativeElement.querySelector(".ui-cac__swap-item:not([data-out])");
    expect(current.textContent).toContain("Quote copied");
  });

  it("opens the source through onOpenSource instead of navigating", async () => {
    const user = userEvent.setup();
    const onOpenSource = vi.fn();
    const fixture = mount({ defaultOpen: "caching" });
    fixture.componentInstance.onOpenSource.subscribe(onOpenSource);
    await user.click(fixture.nativeElement.querySelector("a[href]") as HTMLAnchorElement);
    expect(onOpenSource).toHaveBeenCalledWith(sources[0]);
  });

  it("skips blank highlight phrases instead of marking every gap", () => {
    const fixture = mount({
      sources: [{ ...sources[0]!, highlight: ["", "  ", "80%"] }, sources[1]!],
      defaultOpen: "caching",
    });
    const quote = fixture.nativeElement.querySelector(".ui-cac__quote") as HTMLElement;
    const marks = [...quote.querySelectorAll("mark")];
    expect(marks.map((mark) => mark.textContent)).toEqual(["80%"]);
    expect(quote.textContent).toBe(sources[0]!.quote);
  });

  it("remakes the caption item and crossfades back to its resting count", () => {
    const fixture = mount();
    const caption = fixture.nativeElement.querySelector(".ui-cac__caption") as HTMLElement;
    const item = (): Element | null => caption.querySelector(".ui-cac__swap-item:not([data-out])");
    const before = item();
    const source = chip(fixture, "caching");
    source.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    fixture.detectChanges();
    (fixture.nativeElement.querySelector(".ui-cac__chips") as HTMLElement).dispatchEvent(
      new PointerEvent("pointerout", { bubbles: true, pointerType: "mouse" }),
    );
    fixture.detectChanges();
    const out = caption.querySelector(".ui-cac__swap-item[data-out]");
    expect(out?.textContent).toContain("Tokenwise");
    expect(item()?.textContent).toContain("3 of 4 sentences backed by a source");
    expect(item()).not.toBe(before);
  });

  it("lights the first marker and chip on the storyboard's pointerover, and clears on pointerout", () => {
    const fixture = mount();
    const root = fixture.nativeElement as HTMLElement;
    const marker = root.querySelector(".ui-cac__marker[data-source='caching']") as HTMLElement;
    marker.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
    fixture.detectChanges();
    expect(root.querySelector(".ui-cac")?.getAttribute("data-hot")).toBe("mark");
    expect(marker.getAttribute("data-lit")).toBe("");
    expect(chip(fixture, "caching").getAttribute("data-lit")).toBe("");
    expect(chip(fixture, "caching").getAttribute("aria-expanded")).toBe("false");
    expect(root.querySelectorAll(".ui-cac__seg[data-hl]").length).toBe(1);
    marker.dispatchEvent(
      new PointerEvent("pointerout", {
        bubbles: true,
        pointerType: "mouse",
        relatedTarget: marker,
      }),
    );
    fixture.detectChanges();
    expect(root.querySelector(".ui-cac")?.getAttribute("data-hot")).toBe("mark");
    marker.dispatchEvent(
      new PointerEvent("pointerout", {
        bubbles: true,
        pointerType: "mouse",
        relatedTarget: root.querySelector(".ui-cac"),
      }),
    );
    fixture.detectChanges();
    expect(root.querySelector(".ui-cac")?.hasAttribute("data-hot")).toBe(false);
    expect(marker.hasAttribute("data-lit")).toBe(false);
  });

  it("keeps the preview content while it folds away", async () => {
    const user = userEvent.setup();
    const fixture = mount({ defaultOpen: "caching" });
    expect(fixture.nativeElement.textContent).toContain("Prompt caching, explained");
    await user.click(
      fixture.nativeElement.querySelector("button[aria-label='Close source']") as HTMLButtonElement,
    );
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Prompt caching, explained");
  });

  it("falls back to initials when a favicon fails, like React's capture handler", () => {
    const iconHost = TestBed.createComponent(IconHost);
    iconHost.detectChanges();
    const fixture = mount({
      sources: [{ ...sources[0]!, icon: iconHost.componentInstance.icon }, sources[1]!],
      defaultOpen: "caching",
    });
    const glyph = fixture.nativeElement.querySelectorAll(".ui-cac__glyph")[0] as HTMLElement;
    const image = glyph.querySelector("img") as HTMLImageElement;
    image.dispatchEvent(new Event("error"));
    fixture.detectChanges();
    expect(glyph.querySelector("img")).toBeNull();
    expect(glyph.textContent).toBe("T");
  });

  it("skips the outgoing caption under reduced motion", () => {
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes("prefers-reduced-motion"),
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
    try {
      const fixture = mount();
      const caption = fixture.nativeElement.querySelector(".ui-cac__caption") as HTMLElement;
      chip(fixture, "caching").dispatchEvent(
        new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }),
      );
      fixture.detectChanges();
      expect(caption.querySelector(".ui-cac__swap-item[data-out]")).toBeNull();
      expect(caption.querySelector(".ui-cac__swap-item:not([data-out])")?.textContent).toContain(
        "Tokenwise",
      );
    } finally {
      window.matchMedia = original;
    }
  });
});
