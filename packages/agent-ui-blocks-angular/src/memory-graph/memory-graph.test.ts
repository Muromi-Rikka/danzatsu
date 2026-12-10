import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryGraph, type Memory, type MemoryTool } from "./memory-graph";

const agent = { id: "assistant", name: "Assistant", subtitle: "Personal assistant" };

const memories: Memory[] = [
  {
    id: "m1",
    text: "Prefers short answers",
    source: "You asked twice",
    artifact: { name: "Feedback", kind: "chat" },
    learned: 1_700_000_000_000,
    uses: 4,
  },
  {
    id: "m2",
    text: "Q4 design budget €48k",
    artifact: { name: "budget-q4.xlsx" },
    learned: 1_700_000_000_000,
    outdated: true,
  },
];

const tools: MemoryTool[] = [
  { id: "notion", name: "Notion", access: "Read", scope: "Design wiki" },
  { id: "github", name: "GitHub", access: "Read & write", scope: "lumen/web", disabled: true },
];

function create(extra: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(MemoryGraph);
  fixture.componentRef.setInput("agent", agent);
  fixture.componentRef.setInput("memories", memories);
  fixture.componentRef.setInput("tools", tools);
  for (const [key, value] of Object.entries(extra)) fixture.componentRef.setInput(key, value);
  document.body.append(fixture.nativeElement);
  fixture.detectChanges();
  return fixture;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("MemoryGraph", () => {
  it("names every memory and tool with where it came from", () => {
    TestBed.configureTestingModule({ imports: [MemoryGraph] });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;
    const region = root.querySelector("section") as HTMLElement;

    expect(region.getAttribute("aria-label")).toBe("Assistant's memory");
    expect(
      root.querySelector('[aria-label^="Assistant, Personal assistant – 1 memory"]'),
    ).not.toBeNull();
    expect(
      root.querySelector('[aria-label="Prefers short answers, from Feedback"]'),
    ).not.toBeNull();
    expect(
      root.querySelector('[aria-label="Q4 design budget €48k, from budget-q4.xlsx, outdated"]'),
    ).not.toBeNull();
    expect(root.querySelector('[aria-label="Notion, Read, Design wiki"]')).not.toBeNull();
    expect(
      root.querySelector('[aria-label="GitHub, Read & write, lumen/web, switched off"]'),
    ).not.toBeNull();
    expect(root.querySelector('ul[aria-label="Memory"]')).not.toBeNull();
    expect(root.querySelector('ul[aria-label="Tools"]')).not.toBeNull();
  });

  it("opens a memory's card with its artifact, source and switch", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryGraph] });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    await user.click(
      root.querySelector('[aria-label="Prefers short answers, from Feedback"]') as HTMLElement,
    );
    fixture.detectChanges();
    const card = root.querySelector('[role="dialog"]') as HTMLElement;
    expect(card.textContent).toContain("Feedback");
    expect(card.textContent).toContain("You asked twice");
    expect(card.textContent).toContain("Used 4×");
    expect(card.querySelector('[role="switch"]')).not.toBeNull();

    await user.click(card.querySelector('[aria-label="Close"]') as HTMLElement);
    fixture.detectChanges();
    expect(root.querySelector('[role="dialog"]')).toBeNull();
  });

  it("reports forgetting and switching off", async () => {
    const onForget = vi.fn();
    const onToggle = vi.fn();
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryGraph] });
    const fixture = create();
    const subA = fixture.componentInstance.onForget.subscribe(onForget);
    const subB = fixture.componentInstance.onToggle.subscribe(onToggle);
    const root = fixture.nativeElement as HTMLElement;

    await user.click(
      root.querySelector(
        '[aria-label="Q4 design budget €48k, from budget-q4.xlsx, outdated"]',
      ) as HTMLElement,
    );
    fixture.detectChanges();
    await user.click(root.querySelector('[role="dialog"] .ui-mgc__btn') as HTMLElement);
    expect(onForget).toHaveBeenCalledWith(expect.objectContaining({ id: "m2" }));

    await user.click(root.querySelector('[aria-label="Notion, Read, Design wiki"]') as HTMLElement);
    fixture.detectChanges();
    await user.click(root.querySelector('[role="dialog"] [role="switch"]') as HTMLElement);
    expect(onToggle).toHaveBeenCalledWith({ kind: "tool", id: "notion", enabled: false });
    subA.unsubscribe();
    subB.unsubscribe();
  });

  it("lights the tools in use and the memories being recalled", () => {
    TestBed.configureTestingModule({ imports: [MemoryGraph] });
    const fixture = create({ using: ["notion"], recalling: ["m1"] });
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[aria-label="Notion, Read, Design wiki, in use"]')).not.toBeNull();
    expect(
      root.querySelector('[aria-label="Prefers short answers, from Feedback, recalled now"]'),
    ).not.toBeNull();
    expect(root.textContent).toContain("Using Notion");
  });

  it("walks the memories with the arrows and crosses to the agent", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryGraph] });
    create();
    const root = document.body;

    (
      root.querySelector('[aria-label="Prefers short answers, from Feedback"]') as HTMLElement
    ).focus();
    await user.keyboard("{ArrowDown}");
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(/^Q4 design budget/);
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(
      /^Assistant, Personal assistant/,
    );
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Notion, Read, Design wiki");
    await user.keyboard("{ArrowLeft}");
    expect(document.activeElement?.getAttribute("aria-label")).toMatch(
      /^Assistant, Personal assistant/,
    );
  });

  it("adds a catalog tool from the agent's Add panel", async () => {
    const onAddTool = vi.fn();
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryGraph] });
    const fixture = create({
      catalog: [{ id: "slack", name: "Slack", access: "Post messages" }],
    });
    fixture.componentInstance.onAddTool.subscribe(onAddTool);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    await user.click(
      root.querySelector('[aria-label^="Assistant, Personal assistant"]') as HTMLElement,
    );
    fixture.detectChanges();
    await user.click(root.querySelector('[role="dialog"] .ui-mgc__add-btn') as HTMLElement);
    fixture.detectChanges();
    await user.click(root.querySelector('[role="dialog"] .ui-mgc__add-tool') as HTMLElement);
    expect(onAddTool).toHaveBeenCalledWith(expect.objectContaining({ id: "slack" }));
  });

  it("keeps the caller's class on the region and shows the title bar", () => {
    TestBed.configureTestingModule({ imports: [MemoryGraph] });
    const fixture = create({ className: "custom", title: "Assistant memory" });
    const root = fixture.nativeElement as HTMLElement;

    const classes = (root.querySelector(".ui-mgc")?.className ?? "").split(/\s+/).sort();
    expect(classes).toEqual(["custom", "ui-mgc"]);
    expect(root.querySelector(".ui-mgc__title")?.textContent).toBe("Assistant memory");
    expect(root.querySelector(".ui-mgc__stage")).toHaveAttribute("data-wide");
  });

  it("collapses the wide ring into the narrow stack below the breakpoint", () => {
    TestBed.configureTestingModule({ imports: [MemoryGraph] });
    const fixture = create();
    const component = fixture.componentInstance as unknown as {
      width: { set(value: number): void };
    };
    component.width.set(420);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const stage = root.querySelector(".ui-mgc__stage") as HTMLElement;

    expect(stage).not.toHaveAttribute("data-wide");
    expect(root.querySelectorAll(".ui-mgc__head").length).toBeGreaterThan(0);
  });
});
