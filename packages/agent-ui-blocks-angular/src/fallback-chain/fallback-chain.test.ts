import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Component, TemplateRef, computed, viewChild } from "@angular/core";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FallbackChain, type FallbackAttempt } from "./fallback-chain";

@Component({
  selector: "dz-logo-host",
  imports: [FallbackChain],
  template: `
    <dz-fallback-chain [attempts]="attempts()" />
    <ng-template #logo><svg width="14" height="14" viewBox="0 0 24 24"></svg></ng-template>
  `,
})
class LogoHost {
  private readonly logo = viewChild<TemplateRef<unknown>>("logo");
  protected readonly attempts = computed<FallbackAttempt[]>(() => [
    { id: "a", model: "Alpha", status: "failed", logo: this.logo() },
    { id: "b", model: "Beta", status: "waiting" },
  ]);
}

const attempts: FallbackAttempt[] = [
  {
    id: "opus",
    model: "Opus 5.5",
    provider: "AWS Bedrock",
    region: "us-east-1",
    status: "failed",
    duration: 900,
    reason: "Rate limited · 429",
    cost: 0.01,
  },
  { id: "grok", model: "Grok 5", status: "trying", startedAt: 1000, timeout: 5000 },
  { id: "sonnet", model: "Sonnet 5", status: "waiting" },
];

const live: ComponentFixture<FallbackChain>[] = [];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<FallbackChain> {
  const fixture = TestBed.createComponent(FallbackChain);
  fixture.componentRef.setInput("attempts", attempts);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  document.body.appendChild(fixture.nativeElement);
  fixture.detectChanges();
  live.push(fixture);
  return fixture;
}

function host(fixture: ComponentFixture<FallbackChain>): HTMLElement {
  return fixture.nativeElement;
}

function items(fixture: ComponentFixture<FallbackChain>): HTMLElement[] {
  return Array.from(host(fixture).querySelectorAll<HTMLElement>(".ui-fbkc__model"));
}

afterEach(() => {
  while (live.length) {
    const fixture = live.pop();
    fixture?.destroy();
  }
  document.body.replaceChildren();
});

describe("FallbackChain", () => {
  it("lists the models in the order they are tried", () => {
    const fixture = mount({ route: "openrouter/auto" });
    const list = host(fixture).querySelector("ol");
    expect(list?.getAttribute("aria-label")).toBe("Models, in the order they're tried");
    const entries = items(fixture);
    expect(entries).toHaveLength(3);
    expect(entries[0]!.textContent).toContain("Opus 5.5");
    expect(entries[0]!.textContent).toContain("Rate limited · 429");
    expect(entries[1]!.textContent).toContain("Grok 5");
    expect(entries[2]!.textContent).toContain("Sonnet 5");
  });

  it("announces the attempt being tried", () => {
    const fixture = mount({ now: 2000 });
    expect(host(fixture).querySelector('[role="status"]')?.textContent).toContain("Attempt 2 of 3");
  });

  it("announces the answer", () => {
    const fixture = mount({
      attempts: [{ id: "opus", model: "Opus 5.5", status: "answered", duration: 8500 }],
      response: { name: "Inbox", text: "Here it is" },
    });
    const status = host(fixture).querySelector('[role="status"]');
    expect(status?.textContent).toContain("Answered");
    expect(status?.textContent).toContain("$0");
  });

  it("counts what was tried and its total cost", () => {
    const fixture = mount({ now: 2000 });
    const cost = host(fixture).querySelector('[aria-label="Cost so far"]');
    const time = host(fixture).querySelector('[aria-label="Time so far"]');
    expect(cost?.textContent).toBe("$0.010");
    expect(time?.textContent).toContain("1.9s");
  });

  it("ties each hover card to its element", async () => {
    const fixture = mount({ request: { name: "Ticket", text: "Summarize this" } });
    const user = userEvent.setup();
    const model = items(fixture)[0]!;
    await user.click(model);
    const described = model.getAttribute("aria-describedby");
    expect(described).toBeTruthy();
    const tooltip = document.getElementById(described!);
    expect(tooltip?.getAttribute("role")).toBe("tooltip");
    expect(tooltip?.textContent).toContain("AWS Bedrock");
    expect(tooltip?.textContent).toContain("us-east-1");
    expect(tooltip?.textContent).toContain("900ms");
  });

  it("writes every state out instead of relying on colour", () => {
    const fixture = mount({
      attempts: [
        { id: "a", model: "A", status: "answered", duration: 1200 },
        { id: "b", model: "B", status: "skipped" },
      ],
    });
    expect(host(fixture).textContent).toContain("Answered");
    expect(host(fixture).textContent).toContain("Not needed");
  });

  it("offers Retry once every model failed", async () => {
    const onRetry = vi.fn();
    const fixture = mount({
      attempts: [
        { id: "a", model: "A", status: "failed" },
        { id: "b", model: "B", status: "failed" },
      ],
      retryable: true,
    });
    fixture.componentInstance.onRetry.subscribe(onRetry);
    const user = userEvent.setup();
    expect(host(fixture).querySelector('[role="status"]')?.textContent).toContain(
      "No model answered",
    );
    await user.click(
      Array.from(host(fixture).querySelectorAll<HTMLButtonElement>("button")).find((element) =>
        element.textContent?.includes("Retry"),
      )!,
    );
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("shows no retry while a model is still trying", () => {
    const fixture = mount({ retryable: true });
    expect(
      Array.from(host(fixture).querySelectorAll("button")).some((element) =>
        element.textContent?.includes("Retry"),
      ),
    ).toBe(false);
  });

  it("survives having no models", () => {
    const fixture = mount({ attempts: [] });
    expect(host(fixture).textContent).toContain("No models in this chain");
    expect(host(fixture).textContent).toContain("Waiting for an answer");
  });

  it("marks the model after the one being tried as up next", () => {
    const fixture = mount({
      attempts: [
        { id: "a", model: "A", status: "trying", startedAt: 1000, timeout: 5000 },
        { id: "b", model: "B", status: "waiting" },
      ],
      now: 1500,
    });
    expect(host(fixture).textContent).toContain("Up next");
  });

  it("keeps the hover card ids unique across instances", () => {
    const first = mount({ attempts: [{ id: "a", model: "A", status: "waiting" }] });
    const second = mount({ attempts: [{ id: "a", model: "A", status: "waiting" }] });
    const ids = Array.from(host(first).querySelectorAll('[role="tooltip"]')).concat(
      Array.from(host(second).querySelectorAll('[role="tooltip"]')),
    );
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids.map((element) => element.id)).size).toBe(ids.length);
  });

  it("gives the logo chip only to models that bring a logo", () => {
    const fixture = TestBed.createComponent(LogoHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const marks = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(".ui-fbkc__mark"),
    );
    expect(marks).toHaveLength(2);
    expect(marks[0]!.hasAttribute("data-logo")).toBe(true);
    expect(marks[0]!.querySelector("svg")).not.toBeNull();
    expect(marks[1]!.hasAttribute("data-logo")).toBe(false);
    expect(marks[1]!.textContent?.trim()).toBe("B");
    fixture.destroy();
  });

  it("falls back to initials when a logo fails to load", () => {
    const fixture = TestBed.createComponent(LogoHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const marks = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(".ui-fbkc__mark"),
    );
    const svg = marks[0]!.querySelector("svg")!;
    svg.dispatchEvent(new Event("error"));
    fixture.detectChanges();
    expect(marks[0]!.hasAttribute("data-logo")).toBe(false);
    expect(marks[0]!.textContent?.trim()).toBe("A");
    fixture.destroy();
  });
});
