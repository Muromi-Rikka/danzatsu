import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  ModelRouter,
  type ModelRouterProps,
  type RouterModel,
  type RouterPolicy,
  type RouterStrategy,
} from "./model-router";

const models: RouterModel[] = [
  { id: "opus", name: "Claude Opus 5.5", provider: "Anthropic", p95: 2.16, cost: 0.0126 },
  { id: "gpt", name: "GPT-5.5", provider: "OpenAI", p95: 1.34, cost: 0.0048 },
  { id: "flash", name: "Gemini 3 Flash", provider: "Google", p95: 0.64, cost: 0.0007 },
];

const strategies: RouterStrategy[] = [
  { id: "cost", label: "Cost", shares: { opus: 6, gpt: 30, flash: 64 } },
  { id: "balanced", label: "Balanced", shares: { opus: 20, gpt: 50, flash: 30 } },
  { id: "quality", label: "Quality", shares: { opus: 60, gpt: 32, flash: 8 } },
];

const live: RouterPolicy = {
  strategy: "balanced",
  fallback: { enabled: true, from: "opus", to: "gpt" },
};

function mount(overrides: Partial<ModelRouterProps> = {}): ComponentFixture<ModelRouter> {
  const fixture = TestBed.createComponent(ModelRouter);
  const props: Partial<ModelRouterProps> = {
    models,
    strategies,
    live,
    version: 14,
    environment: "chat-prod",
    ...overrides,
  };
  for (const [name, value] of Object.entries(props)) {
    if (value !== undefined) fixture.componentRef.setInput(name, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function pick(fixture: ComponentFixture<ModelRouter>, selector: string): HTMLElement {
  const found = fixture.nativeElement.querySelector(selector);
  if (!found) throw new Error(`not found: ${selector}`);
  return found as HTMLElement;
}

function textOf(fixture: ComponentFixture<ModelRouter>, selector: string): string {
  return fixture.nativeElement.querySelector(selector)?.textContent ?? "";
}

function radio(fixture: ComponentFixture<ModelRouter>, name: string): HTMLElement {
  const found = [...fixture.nativeElement.querySelectorAll("[role='radio']")].find(
    (node: Element) => node.textContent?.trim() === name,
  );
  if (!found) throw new Error(`radio not found: ${name}`);
  return found as HTMLElement;
}

describe("ModelRouter", () => {
  it("renders the routes as a table with a row header per model", () => {
    const fixture = mount();
    expect(fixture.nativeElement.querySelector("table")).not.toBeNull();
    const headers = [...fixture.nativeElement.querySelectorAll("th[scope='col']")].map(
      (node: Element) => node.textContent,
    );
    expect(headers).toEqual(["Routes", "Share", "p95", "$ / 1K"]);
    const rowHeaders = [...fixture.nativeElement.querySelectorAll("th[scope='row']")].map(
      (node: Element) => node.getAttribute("aria-label"),
    );
    expect(rowHeaders).toContain("Claude Opus 5.5, Anthropic");
    expect(fixture.nativeElement.textContent).toContain("2.16 s");
    expect(fixture.nativeElement.textContent).toContain("$0.0126");
  });

  it("blends the shares into a single cost", () => {
    const fixture = mount();
    expect(fixture.nativeElement.textContent).toContain("$0.0051");
  });

  it("moves between strategies with the arrows of one tab stop", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onChange.subscribe(onChange);
    const balanced = pick(fixture, "[role='radio'][aria-checked='true']");
    expect(balanced.textContent?.trim()).toBe("Balanced");
    balanced.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    const quality = pick(fixture, "[role='radio'][aria-checked='true']");
    expect(quality.textContent?.trim()).toBe("Quality");
    expect(onChange).toHaveBeenCalledWith({ strategy: "quality", fallback: live.fallback });
    await user.keyboard("{Home}");
    fixture.detectChanges();
    expect(pick(fixture, "[role='radio'][aria-checked='true']").textContent?.trim()).toBe("Cost");
  });

  it("keeps one tab stop in the strategy radiogroup", () => {
    const fixture = mount();
    const radios = [...fixture.nativeElement.querySelectorAll("[role='radio']")];
    const stops = radios.filter((radio) => radio.getAttribute("tabindex") !== "-1");
    expect(stops).toHaveLength(1);
  });

  it("turns the fallback off and dims the rule", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const toggle = pick(fixture, "[role='switch']");
    expect(toggle.getAttribute("aria-checked")).toBe("true");
    await user.click(toggle);
    fixture.detectChanges();
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(toggle.closest(".ui-mrc__fallback")?.hasAttribute("data-off")).toBe(true);
  });

  it("picks a fallback model from its menu with the keyboard", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const fixture = mount();
    fixture.componentInstance.onChange.subscribe(onChange);
    const picker = pick(fixture, "[aria-label='Retry on: GPT-5.5']");
    picker.focus();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(picker.getAttribute("aria-expanded")).toBe("true");
    const menu = pick(fixture, ".ui-mrc__menu");
    expect(menu.getAttribute("role")).toBe("menu");
    const items = [...menu.querySelectorAll(".ui-mrc__item")].map((item) => item.textContent);
    expect(items).toEqual(["Claude Opus 5.5$0.0126", "GPT-5.5$0.0048", "Gemini 3 Flash$0.0007"]);
    await user.keyboard("{ArrowDown}");
    fixture.detectChanges();
    await user.keyboard("{Enter}");
    fixture.detectChanges();
    expect(onChange).toHaveBeenCalledWith({
      strategy: "balanced",
      fallback: { enabled: true, from: "opus", to: "flash" },
    });
    expect(
      fixture.nativeElement.querySelector("[aria-label='Retry on: Gemini 3 Flash']"),
    ).not.toBeNull();
  });

  it("closes the menu with Escape and puts focus back on the picker", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const picker = pick(fixture, "[aria-label='If this model fails: Claude Opus 5.5']");
    await user.click(picker);
    fixture.detectChanges();
    expect(picker.getAttribute("aria-expanded")).toBe("true");
    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(picker.getAttribute("aria-expanded")).toBe("false");
    expect(picker).toHaveFocus();
  });

  it("holds the deploy button until something changed, then deploys", async () => {
    const user = userEvent.setup();
    const onDeploy = vi.fn(() => Promise.resolve());
    const fixture = mount({ onDeploy });
    const deploy = pick(fixture, ".ui-mrc__deploy");
    expect(deploy.getAttribute("aria-disabled")).toBe("true");
    expect(textOf(fixture, ".ui-mrc__status span")).toBe("Policy v14 · Live on chat-prod");

    await user.click(radio(fixture, "Quality"));
    fixture.detectChanges();
    expect(deploy.getAttribute("aria-disabled")).toBe("false");
    expect(textOf(fixture, ".ui-mrc__status span")).toBe("Policy v14 · Unsaved changes");
    expect(textOf(fixture, ".ui-mrc__delta")).toContain("+");

    await user.click(deploy);
    expect(onDeploy).toHaveBeenCalledWith({ strategy: "quality", fallback: live.fallback });
  });

  it("reverts to the live policy and moves focus to deploy", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.click(radio(fixture, "Quality"));
    fixture.detectChanges();
    expect(pick(fixture, ".ui-mrc__ghost")).not.toBeNull();
    await user.click(pick(fixture, ".ui-mrc__ghost"));
    fixture.detectChanges();
    expect(pick(fixture, "[role='radio'][aria-checked='true']").textContent?.trim()).toBe(
      "Balanced",
    );
    expect(pick(fixture, ".ui-mrc__deploy")).toHaveFocus();
  });

  it("reads no models when the list is empty", () => {
    const fixture = mount({ models: [], strategies: [] });
    expect(textOf(fixture, ".ui-mrc__empty")).toBe("No models to route to");
    expect(fixture.nativeElement.querySelector("table")).toBeNull();
  });

  it("hides the fallback rule for a single model", () => {
    const fixture = mount({ models: [models[0]!] });
    expect(fixture.nativeElement.querySelector("[role='switch']")).toBeNull();
  });
});
