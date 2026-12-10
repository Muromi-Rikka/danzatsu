import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  DeepResearchProgress,
  type DeepResearchProgressProps,
  type ResearchSection,
  type ResearchSource,
} from "./deep-research-progress";

const sources: ResearchSource[] = [
  {
    id: "s1",
    title: "EU AI Act timeline",
    domain: "europa.eu",
    status: "read",
    quote: "Rules land in waves.",
  },
  { id: "s2", title: "Model cards", domain: "arxiv.org", status: "reading" },
  { id: "s3", title: "Vendor notes", domain: "openai.com", status: "queued" },
];

const sections: ResearchSection[] = [
  { id: "r1", title: "What changed", status: "done", words: 320, cites: ["s1"] },
  { id: "r2", title: "Who it hits", status: "writing", summary: "Still gathering vendor rules." },
];

function mount(
  overrides: Partial<DeepResearchProgressProps> = {},
): ComponentFixture<DeepResearchProgress> {
  const fixture = TestBed.createComponent(DeepResearchProgress);
  const props: Partial<DeepResearchProgressProps> = {
    question: "Q",
    sources,
    sections,
    ...overrides,
  };
  for (const [name, value] of Object.entries(props)) {
    if (value !== undefined) fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function textOf(fixture: ComponentFixture<DeepResearchProgress>, selector: string): string {
  return fixture.nativeElement.querySelector(selector)?.textContent ?? "";
}

describe("DeepResearchProgress", () => {
  it("names the region, the clock and the counts", () => {
    const fixture = mount({ question: "What changed in the AI Act", elapsed: 75 });
    expect(pick(fixture, "section").getAttribute("aria-label")).toBe(
      "Deep research: What changed in the AI Act",
    );
    expect(textOf(fixture, ".ui-rshc__state").trim()).toBe("1:15");
    const stats = [...fixture.nativeElement.querySelectorAll(".ui-rshc__stat")].map(
      (node: Element) => node.textContent,
    );
    expect(stats).toContain("Sources1 / 3");
    expect(stats).toContain("1/2sections");
  });

  it("names every source with its state and shows its card on hover", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const list = pick(fixture, "[role='listbox']");
    const read = pick(fixture, "[role='option'][aria-label='EU AI Act timeline, europa.eu, read']");
    expect(list).not.toBeNull();
    expect(
      pick(fixture, "[role='option'][aria-label='Model cards, arxiv.org, reading']"),
    ).not.toBeNull();
    await user.click(read);
    fixture.detectChanges();
    const drawer = list.querySelector(".ui-rshc__pop");
    expect(drawer?.textContent).toContain("Rules land in waves.");
    expect(drawer?.textContent).toContain("What changed");
  });

  it("offers Dig deeper on unfinished sections and reports it", async () => {
    const user = userEvent.setup();
    const onDeeper = vi.fn();
    const fixture = mount({ onDeeper });
    expect(
      fixture.nativeElement.querySelector("[aria-label='Dig deeper into What changed']"),
    ).toBeNull();
    await user.click(pick(fixture, "[aria-label='Dig deeper into Who it hits']"));
    expect(onDeeper).toHaveBeenCalledWith("r2");
  });

  it("writes the section summary and words", () => {
    const fixture = mount();
    const rows = [...fixture.nativeElement.querySelectorAll(".ui-rshc__sec")];
    const first = rows[0] as HTMLElement;
    const second = rows[1] as HTMLElement;
    expect(first.querySelector(".ui-rshc__sec-sum")?.textContent).toBe("");
    expect(first.querySelector(".ui-rshc__words")?.textContent).toBe("320 words");
    expect(second.querySelector(".ui-rshc__sec-sum")?.textContent).toBe(
      "Still gathering vendor rules.",
    );
    expect(second.getAttribute("data-status")).toBe("writing");
  });

  it("stops, then swaps Stop for Open report when done", async () => {
    const user = userEvent.setup();
    const onStop = vi.fn();
    const onOpen = vi.fn();
    const fixture = mount({ onStop });
    await user.click(pick(fixture, ".ui-rshc__btn"));
    expect(onStop).toHaveBeenCalled();
    fixture.componentRef.setInput("status", "done");
    fixture.componentRef.setInput("onOpen", onOpen);
    fixture.detectChanges();
    expect(
      [...fixture.nativeElement.querySelectorAll("button")].some(
        (button: Element) => button.textContent?.trim() === "Stop",
      ),
    ).toBe(false);
    expect(textOf(fixture, ".ui-rshc__state").trim()).toBe("Ready");
    await user.click(pick(fixture, ".ui-rshc__btn--primary"));
    expect(onOpen).toHaveBeenCalled();
  });

  it("announces the reading source politely", () => {
    const fixture = mount();
    expect(pick(fixture, ".ui-rshc__sr").getAttribute("aria-live")).toBe("polite");
  });
});

function pick(fixture: ComponentFixture<DeepResearchProgress>, selector: string): HTMLElement {
  const found = fixture.nativeElement.querySelector(selector);
  if (!found) throw new Error(`not found: ${selector}`);
  return found as HTMLElement;
}
