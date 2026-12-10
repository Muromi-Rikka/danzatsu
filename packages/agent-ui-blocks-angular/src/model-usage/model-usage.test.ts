import { ComponentFixture, TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { ModelUsage, type UsageCompany } from "./model-usage";

const companies: UsageCompany[] = [
  {
    id: "a",
    name: "Anthropic",
    models: [
      {
        id: "opus",
        name: "Claude Opus 5.5",
        usage: { tokens: 1240000, cost: 14.88, requests: 477 },
        tasks: { code: { tokens: 496000 } },
      },
      {
        id: "sonnet",
        name: "Claude Sonnet 5.5",
        usage: { tokens: 2180000, cost: 6.54, requests: 838 },
        tasks: { code: { tokens: 1090000 } },
      },
    ],
  },
  {
    id: "b",
    name: "OpenAI",
    models: [
      {
        id: "gpt",
        name: "GPT-5.5",
        usage: { tokens: 1520000, cost: 7.6, requests: 585 },
        tasks: { code: { tokens: 532000 } },
      },
      { id: "mini", name: "GPT-5.5 mini", usage: { tokens: 930000, cost: 0.56, requests: 358 } },
    ],
  },
];

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<ModelUsage> {
  const fixture = TestBed.createComponent(ModelUsage);
  fixture.componentRef.setInput("companies", companies);
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function buttonWith(fixture: ComponentFixture<ModelUsage>, label: string): HTMLButtonElement {
  return fixture.nativeElement.querySelector(`button[aria-label="${label}"]`) as HTMLButtonElement;
}

function groupWith(fixture: ComponentFixture<ModelUsage>, label: string): HTMLElement | null {
  return fixture.nativeElement.querySelector(`[role="group"][aria-label="${label}"]`);
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("ModelUsage", () => {
  it("renders one column per company with the axis names", () => {
    const fixture = mount();
    expect(groupWith(fixture, "Tokens per company")).not.toBeNull();
    for (const name of ["Anthropic", "OpenAI"]) {
      expect(fixture.nativeElement.querySelector(`[title="${name}"]`)).not.toBeNull();
    }
    expect(buttonWith(fixture, "Anthropic: 3.42M")).not.toBeNull();
    expect(buttonWith(fixture, "OpenAI: 2.45M")).not.toBeNull();
  });

  it("sums the models into a grand total and shows the change since the previous period", () => {
    const fixture = mount({ previous: { tokens: 4820000 } });
    expect(
      (fixture.nativeElement.querySelector(".ui-muc__total b") as HTMLElement).textContent.trim(),
    ).toBe("5.87M");
    const change = fixture.nativeElement.querySelector(".ui-muc__change") as HTMLElement;
    expect(change.getAttribute("data-down")).toBeNull();
    expect(change.textContent.replace(/\s+/g, " ").trim()).toBe("+22% since last week");
  });

  it("switches measures with the tabs", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    const cost = [...fixture.nativeElement.querySelectorAll(".ui-muc__tab")].find(
      (tab: HTMLElement) => tab.textContent.trim() === "Cost",
    ) as HTMLButtonElement;
    await user.click(cost);
    fixture.detectChanges();
    fixture.detectChanges();
    expect(groupWith(fixture, "Cost per company")).not.toBeNull();
    expect(buttonWith(fixture, "Anthropic: $21.42")).not.toBeNull();
  });

  it("opens the tooltip with the per-model breakdown on hover", async () => {
    const user = userEvent.setup();
    const fixture = mount();
    await user.hover(buttonWith(fixture, "Anthropic: 3.42M"));
    fixture.detectChanges();
    const tip = fixture.nativeElement.querySelector(".ui-muc__tip") as HTMLElement;
    expect(tip.getAttribute("data-open")).toBe("");
    expect(tip.textContent).toContain("Claude Opus 5.5");
    expect(tip.textContent).toContain("Total");
  });

  it("lists the task breakdown across models", () => {
    const fixture = mount();
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain("Tasks across all models");
    const list = fixture.nativeElement.querySelector(
      'ul[aria-label="Tasks across all models"]',
    ) as HTMLElement;
    expect(list.textContent).toContain("Code");
  });

  it("reads an empty period out", () => {
    const fixture = mount({
      companies: [{ id: "a", name: "Anthropic" }],
      title: "This week",
    });
    expect(
      (fixture.nativeElement.querySelector(".ui-muc__empty") as HTMLElement).textContent,
    ).toMatch(/No usage this week/);
  });

  it("shows a flat change when the period matches the previous one", () => {
    const fixture = mount({ previous: { tokens: 5870000 } });
    const change = fixture.nativeElement.querySelector(".ui-muc__change") as HTMLElement;
    expect(change.textContent.replace(/\s+/g, " ").trim()).toBe("0% since last week");
    expect(change.getAttribute("data-down")).toBeNull();
  });
});
