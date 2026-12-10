import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  ReasoningSummary,
  type ReasonModel,
  type ReasonSource,
  type ReasonStep,
} from "./reasoning-summary";

const STEPS: ReasonStep[] = [
  { id: "s1", kind: "search", label: "Searched the docs for rate limits", model: "opus", ms: 1800 },
  {
    id: "s2",
    kind: "analyze",
    label: "Compared the limits across three plans",
    model: "grok",
    ms: 2200,
  },
  { id: "s3", kind: "test", label: "Ran it against the sandbox", model: "gpt", ms: 3400 },
];

const MODELS: ReasonModel[] = [
  {
    id: "opus",
    name: "Claude Opus 5.5",
    effort: "medium",
    role: "Researching",
    provider: "Anthropic",
    tokens: { input: 1200, output: 340 },
    cost: 0.12,
  },
  { id: "grok", name: "Grok 5", effort: "high", role: "Analyzing", provider: "xAI" },
  { id: "gpt", name: "GPT-5.5", effort: "max", role: "Solving", provider: "OpenAI" },
];

const SOURCES: ReasonSource[] = [
  { id: "a", name: "Anthropic docs", detail: "Rate limits", href: "https://example.com/limits" },
  { id: "b", name: "OpenAI cookbook", detail: "Backoff patterns" },
];

function mount(overrides: Record<string, unknown> = {}) {
  const fixture = TestBed.createComponent(ReasoningSummary);
  fixture.componentRef.setInput("steps", STEPS);
  fixture.componentRef.setInput("models", MODELS);
  fixture.componentRef.setInput("sources", SOURCES);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: { nativeElement: HTMLElement }): HTMLElement {
  return fixture.nativeElement;
}

function panel(fixture: { nativeElement: HTMLElement }, control: HTMLElement): HTMLElement {
  const node = root(fixture).querySelector<HTMLElement>(
    `#${control.getAttribute("aria-controls")}`,
  );
  if (!node) throw new Error("Reasoning panel is missing");
  return node;
}

function modelRow(fixture: { nativeElement: HTMLElement }, name: string): HTMLElement | null {
  const button = root(fixture).querySelector<HTMLElement>(`button[aria-label^="${name}"]`);
  return button?.closest<HTMLElement>(".ui-rsc__model") ?? null;
}

describe("ReasoningSummary", () => {
  it("sums the time and names the bar by kind", () => {
    const fixture = mount();

    expect(root(fixture).querySelector("section[aria-label='Reasoning summary']")).toHaveClass(
      "ui-rsc",
    );
    expect(root(fixture).textContent).toContain("Reasoned for");
    expect(root(fixture).textContent).toContain("7.4s");
    expect(
      root(fixture).querySelector(
        "[role='img'][aria-label='Search 1.8s, Analyze 2.2s, Test 3.4s']",
      ),
    ).not.toBeNull();
  });

  it("walks the kinds with the arrow keys and lights what belongs with them", async () => {
    const user = userEvent.setup();
    const fixture = mount();

    await user.tab();
    expect(document.activeElement).toHaveAttribute("data-kind", "search");

    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();

    expect(document.activeElement).toHaveAttribute("data-kind", "analyze");
    expect(document.activeElement).toHaveAttribute("aria-pressed", "true");
    expect(modelRow(fixture, "Grok 5")).toHaveAttribute("data-lit");
    expect(modelRow(fixture, "Claude Opus 5.5")).not.toHaveAttribute("data-lit");

    await user.keyboard("{End}");
    fixture.detectChanges();
    expect(document.activeElement).toHaveAttribute("data-kind", "test");
  });

  it("walks the models and opens one's details", async () => {
    const user = userEvent.setup();
    const fixture = mount();

    const row = root(fixture).querySelector<HTMLElement>(
      "button[aria-label='Claude Opus 5.5, Researching, 1.8s, medium effort']",
    );
    if (!row) throw new Error("Model row is missing");
    expect(row).toHaveAttribute("aria-expanded", "false");

    await user.click(row);
    fixture.detectChanges();

    expect(row).toHaveAttribute("aria-expanded", "true");
    const details = panel(fixture, row);
    expect(details).toHaveAttribute("data-open");
    expect(details.textContent).toContain("Anthropic");
    expect(details.textContent).toContain("$0.12");
  });

  it("opens Sources and Steps, and Escape closes them", async () => {
    const user = userEvent.setup();
    const fixture = mount({ sourceCount: 24 });

    const sources = root(fixture).querySelector<HTMLElement>(".ui-rsc__sources[aria-controls]");
    if (!sources) throw new Error("Sources toggle is missing");
    expect(sources.textContent).toContain("Searched 24 sources");
    await user.click(sources);
    fixture.detectChanges();
    expect(sources).toHaveAttribute("aria-expanded", "true");
    expect(panel(fixture, sources)).toHaveAttribute("data-open");
    const link = root(fixture).querySelector<HTMLAnchorElement>(
      "a[href='https://example.com/limits']",
    );
    expect(link?.textContent).toBe("Anthropic docs");

    const steps = root(fixture).querySelector<HTMLElement>("button[aria-label='Steps']");
    if (!steps) throw new Error("Steps toggle is missing");
    await user.click(steps);
    fixture.detectChanges();
    expect(steps).toHaveAttribute("aria-expanded", "true");
    expect(panel(fixture, steps).textContent).toContain("Searched the docs for rate limits");

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(sources).toHaveAttribute("aria-expanded", "false");
    expect(panel(fixture, sources)).not.toHaveAttribute("data-open");
    expect(steps).toHaveAttribute("aria-expanded", "false");
  });

  it("says it is reasoning while a step runs", () => {
    const fixture = mount({
      steps: [
        ...STEPS,
        { id: "s4", kind: "code", label: "Writing the retry", model: "gpt", running: true },
      ],
      running: true,
      estimate: 12_000,
    });

    expect(root(fixture).querySelector(".ui-rsc__live")?.textContent).toBe("Reasoning");
    expect(root(fixture).querySelector(".ui-rsc__rest")).not.toBeNull();
    expect(root(fixture).querySelector(".ui-rsc__seg[data-running]")).not.toBeNull();
  });

  it("falls back on broken data", () => {
    const fixture = mount({
      steps: [
        { id: "x", kind: "vibing", label: "", ms: Number.NaN },
        { id: "y", kind: "search", label: "Searched", ms: 1000 },
      ],
      kinds: { vibing: { label: "Vibing", color: "#e11d48" } },
      models: [],
      sources: [],
    });

    expect(
      [...root(fixture).querySelectorAll(".ui-rsc__kind-name")].some(
        (node) => node.textContent === "Vibing",
      ),
    ).toBe(true);
    expect(
      root(fixture).querySelector("[role='img'][aria-label='Vibing 0.0s, Search 1.0s']"),
    ).not.toBeNull();
  });

  it("renders kind icons and model logos passed as templates", () => {
    const fixture = mount({
      models: [
        {
          id: "opus",
          name: "Claude Opus 5.5",
          effort: "medium",
          role: "Researching",
          logo: null,
        },
      ],
      sources: [],
    });
    expect(root(fixture).querySelector(".ui-rsc__model .ui-rsc__logo b")?.textContent).toBe("C");
    expect(root(fixture).querySelector(".ui-rsc__kind .ui-rsc__icon svg")).not.toBeNull();
  });
});
