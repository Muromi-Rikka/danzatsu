import { flush } from "solid-js";
import { render, screen, within } from "@solidjs/testing-library";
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

function panel(control: HTMLElement): HTMLElement {
  const node = document.getElementById(control.getAttribute("aria-controls") ?? "");
  if (!node) throw new Error("Reasoning panel is missing");
  return node;
}

describe("ReasoningSummary", () => {
  it("sums the time and names the bar by kind", () => {
    render(() => <ReasoningSummary steps={STEPS} models={MODELS} />);
    flush();

    expect(screen.getByRole("region", { name: "Reasoning summary" })).toHaveClass("ui-rsc");
    expect(screen.getByText("Reasoned for")).toBeInTheDocument();
    expect(screen.getByText("7.4s")).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: "Search 1.8s, Analyze 2.2s, Test 3.4s" }),
    ).toBeInTheDocument();
  });

  it("walks the kinds with the arrow keys and lights what belongs with them", async () => {
    const user = userEvent.setup();
    render(() => <ReasoningSummary steps={STEPS} models={MODELS} />);
    flush();

    await user.tab();
    expect(document.activeElement).toHaveAttribute("data-kind", "search");

    await user.keyboard("{ArrowRight}");
    flush();

    expect(document.activeElement).toHaveAttribute("data-kind", "analyze");
    expect(document.activeElement).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: /Grok 5/ }).closest(".ui-rsc__model"),
    ).toHaveAttribute("data-lit");
    expect(
      screen.getByRole("button", { name: /Claude Opus 5.5/ }).closest(".ui-rsc__model"),
    ).not.toHaveAttribute("data-lit");

    await user.keyboard("{End}");
    expect(document.activeElement).toHaveAttribute("data-kind", "test");
  });

  it("walks the models and opens one's details", async () => {
    const user = userEvent.setup();
    render(() => <ReasoningSummary steps={STEPS} models={MODELS} />);
    flush();

    const row = screen.getByRole("button", {
      name: "Claude Opus 5.5, Researching, 1.8s, medium effort",
    });
    expect(row).toHaveAttribute("aria-expanded", "false");

    await user.click(row);
    flush();

    expect(row).toHaveAttribute("aria-expanded", "true");
    const details = panel(row);
    expect(details).toHaveAttribute("data-open");
    expect(within(details).getByText("Anthropic")).toBeInTheDocument();
    expect(within(details).getByText("$0.12")).toBeInTheDocument();
  });

  it("opens Sources and Steps, and Escape closes them", async () => {
    const user = userEvent.setup();
    render(() => (
      <ReasoningSummary steps={STEPS} models={MODELS} sources={SOURCES} sourceCount={24} />
    ));
    flush();

    const sources = screen.getByRole("button", { name: /24 sources/ });
    await user.click(sources);
    flush();
    expect(sources).toHaveAttribute("aria-expanded", "true");
    expect(panel(sources)).toHaveAttribute("data-open");
    expect(screen.getByRole("link", { name: "Anthropic docs" })).toHaveAttribute(
      "href",
      "https://example.com/limits",
    );

    const steps = screen.getByRole("button", { name: "Steps" });
    await user.click(steps);
    flush();
    expect(steps).toHaveAttribute("aria-expanded", "true");
    expect(within(panel(steps)).getByText("Searched the docs for rate limits")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    flush();
    expect(sources).toHaveAttribute("aria-expanded", "false");
    expect(panel(sources)).not.toHaveAttribute("data-open");
    expect(steps).toHaveAttribute("aria-expanded", "false");
  });

  it("says it is reasoning while a step runs", () => {
    render(() => (
      <ReasoningSummary
        steps={[
          ...STEPS,
          { id: "s4", kind: "code", label: "Writing the retry", model: "gpt", running: true },
        ]}
        models={MODELS}
        running
        estimate={12_000}
      />
    ));
    flush();

    expect(screen.getByText("Reasoning")).toHaveClass("ui-rsc__live");
    expect(document.querySelector(".ui-rsc__rest")).not.toBeNull();
    expect(document.querySelector(".ui-rsc__seg[data-running]")).not.toBeNull();
  });

  it("falls back on broken data", () => {
    render(() => (
      <ReasoningSummary
        steps={[
          { id: "x", kind: "vibing", label: "", ms: Number.NaN },
          { id: "y", kind: "search", label: "Searched", ms: 1000 },
        ]}
        kinds={{ vibing: { label: "Vibing", color: "#e11d48" } }}
      />
    ));
    flush();

    expect(screen.getAllByText("Vibing").length).toBeGreaterThan(0);
    expect(screen.getByRole("img", { name: /Vibing 0.0s, Search 1.0s/ })).toBeInTheDocument();
  });
});
