import { expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { screen } from "@testing-library/vue";
import userEvent from "@testing-library/user-event";
import { render } from "../test-utils";
import {
  ModelRouter,
  type ModelRouterProps,
  type RouterModel,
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

const live = {
  strategy: "balanced",
  fallback: { enabled: true, from: "opus", to: "gpt" },
};

const mount = async (overrides: Partial<ModelRouterProps> = {}) => {
  const result = render(ModelRouter, {
    props: {
      models,
      strategies,
      live,
      version: 14,
      environment: "chat-prod",
      ...overrides,
    },
  });
  await nextTick();
  return result;
};

it("renders the routes as a table with a row header per model", async () => {
  await mount();
  const table = screen.getByRole("table");
  expect(table).toBeDefined();
  for (const heading of ["Routes", "Share", "p95", "$ / 1K"]) {
    expect(screen.getByRole("columnheader", { name: heading })).toBeDefined();
  }
  expect(screen.getByRole("rowheader", { name: "Claude Opus 5.5, Anthropic" })).toBeDefined();
  expect(screen.getByText("2.16 s")).toBeDefined();
  expect(screen.getByText("$0.0126")).toBeDefined();
});

it("blends the shares into a single cost", async () => {
  await mount();
  // 20% · 0.0126 + 50% · 0.0048 + 30% · 0.0007
  expect(screen.getByText("$0.0051")).toBeDefined();
});

it("moves between strategies with the arrows of one tab stop", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  await mount({ onChange });
  const balanced = screen.getByRole("radio", { name: "Balanced" });
  expect(balanced.getAttribute("aria-checked")).toBe("true");
  balanced.focus();
  await user.keyboard("{ArrowRight}");
  const quality = screen.getByRole("radio", { name: "Quality" });
  expect(quality.getAttribute("aria-checked")).toBe("true");
  expect(onChange).toHaveBeenCalledWith({ strategy: "quality", fallback: live.fallback });
  await user.keyboard("{Home}");
  expect(screen.getByRole("radio", { name: "Cost" }).getAttribute("aria-checked")).toBe("true");
});

it("keeps one tab stop in the strategy radiogroup", async () => {
  await mount();
  const stops = screen
    .getAllByRole("radio")
    .filter((radio) => radio.getAttribute("tabindex") !== "-1");
  expect(stops).toHaveLength(1);
});

it("turns the fallback off and dims the rule", async () => {
  const user = userEvent.setup();
  await mount();
  const toggle = screen.getByRole("switch", { name: "Fallback" });
  expect(toggle.getAttribute("aria-checked")).toBe("true");
  await user.click(toggle);
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  expect(toggle.closest(".ui-mrc__fallback")?.hasAttribute("data-off")).toBe(true);
});

it("picks a fallback model from its menu with the keyboard", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  await mount({ onChange });
  const picker = screen.getByRole("button", { name: "Retry on: GPT-5.5" });
  picker.focus();
  await user.keyboard("{Enter}");
  expect(picker.getAttribute("aria-expanded")).toBe("true");
  const menu = document.querySelector(".ui-mrc__menu");
  expect(menu?.getAttribute("role")).toBe("menu");
  const items = [...(menu?.querySelectorAll<HTMLElement>(".ui-mrc__item") ?? [])];
  expect(items.map((item) => item.textContent)).toEqual([
    "Claude Opus 5.5$0.0126",
    "GPT-5.5$0.0048",
    "Gemini 3 Flash$0.0007",
  ]);
  await user.keyboard("{ArrowDown}{Enter}");
  expect(onChange).toHaveBeenCalledWith({
    strategy: "balanced",
    fallback: { enabled: true, from: "opus", to: "flash" },
  });
  expect(screen.getByRole("button", { name: "Retry on: Gemini 3 Flash" })).toBeDefined();
});

it("closes the menu with Escape and puts focus back on the picker", async () => {
  const user = userEvent.setup();
  await mount();
  const picker = screen.getByRole("button", { name: "If this model fails: Claude Opus 5.5" });
  await user.click(picker);
  expect(picker.getAttribute("aria-expanded")).toBe("true");
  await user.keyboard("{Escape}");
  expect(picker.getAttribute("aria-expanded")).toBe("false");
  expect(picker).toHaveFocus();
});

it("holds the deploy button until something changed, then deploys", async () => {
  const user = userEvent.setup();
  const onDeploy = vi.fn(() => Promise.resolve());
  await mount({ onDeploy });
  const deploy = screen.getByRole("button", { name: "Deploy policy" });
  expect(deploy.getAttribute("aria-disabled")).toBe("true");
  expect(screen.getByText("Policy v14 · Live on chat-prod")).toBeDefined();

  await user.click(screen.getByRole("radio", { name: "Quality" }));
  expect(deploy.getAttribute("aria-disabled")).toBe("false");
  expect(screen.getByText("Policy v14 · Unsaved changes")).toBeDefined();
  expect(screen.getByText(/^\+/)).toBeDefined();

  await user.click(deploy);
  expect(onDeploy).toHaveBeenCalledWith({ strategy: "quality", fallback: live.fallback });
});

it("reverts to the live policy and moves focus to deploy", async () => {
  const user = userEvent.setup();
  await mount();
  await user.click(screen.getByRole("radio", { name: "Cost" }));
  const revert = screen.getByRole("button", { name: "Revert" });
  await user.click(revert);
  expect(screen.getByRole("radio", { name: "Balanced" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("button", { name: "Deploy policy" })).toHaveFocus();
});

it("runs the streak animation over every route", async () => {
  await mount();
  await new Promise((resolve) => setTimeout(resolve, 80));
  const streaks = [...document.querySelectorAll<HTMLElement>(".ui-mrc__streak")];
  expect(streaks).toHaveLength(models.length);
  const first = streaks[0]!;
  expect(Number.parseFloat(first.style.opacity)).toBeGreaterThan(0);
  const path = first.querySelector("path")!;
  expect(path.style.strokeDashoffset).toMatch(/^-?\d/);
});

it("reads no models when the list is empty", async () => {
  await mount({ models: [], strategies: [] });
  expect(screen.getByText("No models to route to")).toBeDefined();
  expect(screen.queryByRole("table")).toBeNull();
});

it("hides the fallback rule for a single model", async () => {
  await mount({ models: [models[0]!], strategies });
  expect(screen.queryByRole("switch", { name: "Fallback" })).toBeNull();
});
