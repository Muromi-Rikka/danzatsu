import { ComponentFixture, TestBed } from "@angular/core/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { TokenFlow, type TokenLink } from ".";

const stubMotion = (matches: boolean) =>
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  }));

/** The first band's stroke width, read back from its `M…Lx y+w` path. */
const bandThickness = (container: HTMLElement): number => {
  const path = container.querySelector("path.ui-tflc__band")?.getAttribute("d") ?? "";
  const match = / ([-\d.]+)L[-\d.]+ ([-\d.]+)C/.exec(path);
  return match ? Number(match[2]) - Number(match[1]) : 0;
};

const buttons = (fixture: ComponentFixture<TokenFlow>): HTMLButtonElement[] =>
  [...fixture.nativeElement.querySelectorAll("button.ui-tflc__card")] as HTMLButtonElement[];

const cardNamed = (fixture: ComponentFixture<TokenFlow>, name: RegExp): HTMLButtonElement =>
  buttons(fixture).find((button) => name.test(button.getAttribute("aria-label") ?? "")) ??
  (() => {
    throw new Error(`no card matching ${String(name)}`);
  })();

function mount(inputs: Partial<Record<string, unknown>> = {}): ComponentFixture<TokenFlow> {
  const fixture = TestBed.createComponent(TokenFlow);
  for (const [key, value] of Object.entries(inputs)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

beforeEach(() => {
  // The eased clock is covered on its own below; every other test reads the settled numbers.
  stubMotion(true);
});

afterEach(() => {
  stubMotion(false);
  Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
});

const links: TokenLink[] = [
  { from: "system", to: "sonnet", tokens: 9_000 },
  { from: "tools", to: "sonnet", tokens: 104_000, cost: 0.62 },
  { from: "sonnet", to: "done", tokens: 98_000 },
  { from: "sonnet", to: "retry", tokens: 15_000 },
];

const sources = [
  { id: "system", label: "System prompt", kind: "system" as const },
  { id: "tools", label: "Tool results", kind: "tool" as const, total: 5 },
];
const models = [{ id: "sonnet", label: "Claude Sonnet 5.5", price: 6 }];
const outcomes = [
  { id: "done", label: "Answer delivered", tone: "delivered" as const },
  { id: "retry", label: "Retried", tone: "retried" as const },
];

describe("TokenFlow", () => {
  it("names every card with tokens, cost, share and where it goes", () => {
    const fixture = mount({
      title: "Answer a refund question",
      sources,
      models,
      outcomes,
      links,
    });

    expect(
      cardNamed(
        fixture,
        /^Tool results, 104K tokens, \$0\.62, 92% of all – to Claude Sonnet 5\.5 104K/,
      ),
    ).toBeTruthy();
    expect(
      cardNamed(
        fixture,
        /^Claude Sonnet 5\.5, 113K tokens, \$0\.68, 100% of all, \$0\.0060 per 1K tokens – to Answer delivered 98\.0K, Retried 15\.0K/,
      ),
    ).toBeTruthy();
    expect(
      cardNamed(
        fixture,
        /^Answer delivered, 98\.0K tokens, \$0\.59, 87% of all – from Claude Sonnet 5\.5 98\.0K/,
      ),
    ).toBeTruthy();
  });

  it("switches every card to dollars", async () => {
    const user = userEvent.setup();
    const onUnitChange = vi.fn();
    const fixture = mount({ sources, models, outcomes, links });
    fixture.componentInstance.onUnitChange.subscribe(onUnitChange);

    await user.click(fixture.nativeElement.querySelector('[data-unit="cost"]') as HTMLElement);
    fixture.detectChanges();

    expect(onUnitChange).toHaveBeenCalledWith("cost");
    expect(fixture.nativeElement.querySelector('[data-unit="cost"]')).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(fixture.nativeElement.querySelector('[data-unit="tokens"]')).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(cardNamed(fixture, /^Tool results, 104K tokens, \$0\.62/)).toBeTruthy();
    expect(fixture.nativeElement.querySelector(".ui-tflc__big")?.textContent).toBe("$0.68");
    expect(fixture.nativeElement.querySelector(".ui-tflc__unit")?.textContent).toBe("spent");
  });

  it("moves the unit switch with the arrow keys", async () => {
    const user = userEvent.setup();
    const onUnitChange = vi.fn();
    const fixture = mount({ sources, models, outcomes, links });
    fixture.componentInstance.onUnitChange.subscribe(onUnitChange);

    const tokens = fixture.nativeElement.querySelector('[data-unit="tokens"]') as HTMLElement;
    tokens.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();

    expect(onUnitChange).toHaveBeenCalledWith("cost");
    expect(fixture.nativeElement.querySelector('[data-unit="cost"]')).toHaveFocus();

    await user.keyboard("{ArrowLeft}");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-unit="tokens"]')).toHaveFocus();
  });

  it("opens a model's details with its price and the cards pouring into it", async () => {
    const user = userEvent.setup();
    const fixture = mount({ sources, models, outcomes, links });

    const card = cardNamed(fixture, /^Claude Sonnet 5\.5/);
    await user.click(card);
    fixture.detectChanges();

    expect(card).toHaveAttribute("aria-expanded", "true");
    const detail = fixture.nativeElement.querySelector('[role="dialog"]') as HTMLElement;
    expect(detail).toBeTruthy();
    expect(detail).toHaveAttribute("aria-label", "Claude Sonnet 5.5 details");
    expect(detail.textContent).toContain("$ / 1K");
    expect(detail.textContent).toContain("$0.0060");
    expect(detail.textContent).toContain("From");
    expect(detail.textContent).toContain("To");
    expect(detail.textContent).toContain("System prompt");
    expect(detail.textContent).toContain("Tool results");

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    expect(card).toHaveAttribute("aria-expanded", "false");
    expect(card).toHaveFocus();
  });

  it("closes the details when the pointer lands outside the flow", async () => {
    const user = userEvent.setup();
    const fixture = mount({ sources, models, outcomes, links });
    const elsewhere = document.createElement("button");
    elsewhere.textContent = "Elsewhere";
    document.body.append(elsewhere);

    await user.click(cardNamed(fixture, /^Retried/));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeTruthy();

    await user.click(elsewhere);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="dialog"]')).toBeNull();
    elsewhere.remove();
  });

  it("walks the columns with the arrows and jumps to either end", async () => {
    const user = userEvent.setup();
    const fixture = mount({ sources, models, outcomes, links });

    cardNamed(fixture, /^System prompt/).focus();
    await user.keyboard("{ArrowDown}");
    expect(cardNamed(fixture, /^Tool results/)).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(cardNamed(fixture, /^Claude Sonnet 5\.5/)).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(cardNamed(fixture, /^Answer delivered/)).toHaveFocus();
    await user.keyboard("{Home}");
    expect(cardNamed(fixture, /^System prompt/)).toHaveFocus();
    await user.keyboard("{End}");
    expect(cardNamed(fixture, /^Retried/)).toHaveFocus();
  });

  it("keeps the keyboard walk inside a column", async () => {
    const user = userEvent.setup();
    const fixture = mount({ sources, models, outcomes, links });

    cardNamed(fixture, /^System prompt/).focus();
    await user.keyboard("{ArrowUp}");
    expect(cardNamed(fixture, /^System prompt/)).toHaveFocus();
  });

  it("lights the path of the card under the pointer and dims the rest", async () => {
    const user = userEvent.setup();
    const fixture = mount({ sources, models, outcomes, links });

    await user.hover(cardNamed(fixture, /^Tool results/));
    fixture.detectChanges();
    expect(cardNamed(fixture, /^Tool results/)).not.toHaveAttribute("data-dim");
    expect(cardNamed(fixture, /^Claude Sonnet 5\.5/)).not.toHaveAttribute("data-dim");
    expect(cardNamed(fixture, /^Answer delivered/)).not.toHaveAttribute("data-dim");
    expect(cardNamed(fixture, /^System prompt/)).toHaveAttribute("data-dim");
    expect(fixture.nativeElement.querySelector(".ui-tflc__tag")).toBeNull();

    await user.unhover(cardNamed(fixture, /^Tool results/));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll("[data-dim]")).toHaveLength(0);
  });

  it("shows a model's totals while the pointer rests on it", async () => {
    const user = userEvent.setup();
    const fixture = mount({ sources, models, outcomes, links });

    await user.hover(cardNamed(fixture, /^Claude Sonnet 5\.5/));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-tflc__tag")).toHaveTextContent(
      "Claude Sonnet 5.5113K tokens · $0.68 · 100%",
    );

    await user.unhover(cardNamed(fixture, /^Claude Sonnet 5\.5/));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-tflc__tag")).toBeNull();
  });

  it("merges one band per pair and keeps the diagram taller than its columns", () => {
    const fixture = mount({
      sources,
      models,
      outcomes,
      links: [...links, { from: "tools", to: "sonnet", tokens: 1_000 }],
    });
    expect(fixture.nativeElement.querySelectorAll("path.ui-tflc__band")).toHaveLength(4);
    expect(fixture.nativeElement.querySelectorAll(".ui-tflc__lane")).toHaveLength(4);
    const chart = fixture.nativeElement.querySelector(".ui-tflc__chart") as HTMLElement;
    expect(Number.parseFloat(chart?.style.height ?? "0")).toBeGreaterThanOrEqual(400);
  });

  it("goes to one line per card once a column passes seven", () => {
    const many = Array.from({ length: 9 }, (_, index) => ({
      id: `source-${index}`,
      label: `Source ${index}`,
      kind: "system" as const,
    }));
    const fixture = mount({
      title: "Many sources",
      sources: many,
      models: [{ id: "sonnet", label: "Claude Sonnet 5.5", price: 6 }],
      outcomes: [{ id: "done", label: "Answer delivered", tone: "delivered" as const }],
      links: [{ from: "source-0", to: "sonnet", tokens: 1_000 }],
    });
    expect(fixture.nativeElement.querySelectorAll(".ui-tflc__card[data-slim]")).toHaveLength(9);
  });

  it("goes compact when the flow is narrower than 600px", () => {
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get: () => 480,
    });
    const fixture = mount({ sources, models, outcomes, links });
    expect(fixture.nativeElement.querySelectorAll(".ui-tflc__card[data-compact]")).toHaveLength(5);
  });

  it("shows an empty state when there is nothing to draw", () => {
    const fixture = mount({ title: "Idle", sources: [], models: [], outcomes: [], links: [] });
    expect(fixture.nativeElement.querySelector(".ui-tflc__empty")).toHaveTextContent(
      "No tokens yet",
    );
    expect(fixture.nativeElement.querySelectorAll(".ui-tflc__card")).toHaveLength(0);
  });

  it("drops the comparison badge while the run streams", () => {
    const fixture = mount({ sources, models, outcomes, links, previous: { tokens: 381_000 } });
    expect(fixture.nativeElement.textContent).toContain("−70% vs last run");

    fixture.componentRef.setInput("streaming", true);
    fixture.detectChanges();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Last run 381K");
  });

  it("thickens the bands with the run's tokens instead of jumping to their shares", () => {
    const fixture = mount({
      sources,
      models,
      outcomes,
      links,
      streaming: true,
      previous: { tokens: 381_000 },
    });
    const thin = bandThickness(fixture.nativeElement);

    fixture.componentRef.setInput("streaming", false);
    fixture.detectChanges();
    fixture.detectChanges();
    const full = bandThickness(fixture.nativeElement);
    expect(thin).toBeGreaterThan(0);
    // 113K against the last run's 381K: about three tenths of the settled width.
    expect(thin).toBeLessThan(full * 0.4);
  });

  it("reads same as last run when the volume holds", () => {
    const fixture = mount({ sources, models, outcomes, links, previous: { tokens: 113_000 } });
    expect(fixture.nativeElement.textContent).toContain("Same as last run");
  });

  it("rolls the totals up to the targets when motion is on", () => {
    vi.useFakeTimers({
      toFake: [
        "Date",
        "performance",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        "setTimeout",
        "clearTimeout",
      ],
    });
    stubMotion(false);
    try {
      const fixture = mount({ sources, models, outcomes, links });
      expect(fixture.nativeElement.querySelector(".ui-tflc__big")?.textContent).toBe("0");
      for (let pass = 0; pass < 40; pass += 1) {
        vi.advanceTimersByTime(200);
        fixture.detectChanges();
      }
      expect(fixture.nativeElement.querySelector(".ui-tflc__big")?.textContent).toBe("113K");
    } finally {
      vi.useRealTimers();
    }
  });
});
