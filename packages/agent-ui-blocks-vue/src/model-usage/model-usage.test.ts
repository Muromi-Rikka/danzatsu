import { expect, it } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
import { ModelUsage, type UsageCompany } from ".";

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

it("renders one column per company with the axis names", () => {
  render(ModelUsage, { props: { companies } });
  expect(screen.getByRole("group", { name: "Tokens per company" })).toBeDefined();
  for (const name of ["Anthropic", "OpenAI"]) {
    expect(screen.getByTitle(name)).toBeDefined();
  }
  expect(screen.getByRole("button", { name: "Anthropic: 3.42M" })).toBeDefined();
  expect(screen.getByRole("button", { name: "OpenAI: 2.45M" })).toBeDefined();
});

it("sums the models into a grand total and shows the change since the previous period", () => {
  render(ModelUsage, { props: { companies, previous: { tokens: 4820000 } } });
  expect(screen.getByText("5.87M")).toBeDefined();
  const change = document.querySelector(".ui-muc__change");
  expect(change?.getAttribute("data-down")).toBeNull();
  expect(change?.textContent).toBe("+22% since last week");
});

it("switches measures with the tabs", async () => {
  const user = userEvent.setup();
  render(ModelUsage, { props: { companies } });
  await user.click(screen.getByRole("button", { name: "Cost" }));
  await nextTick();
  expect(screen.getByRole("group", { name: "Cost per company" })).toBeDefined();
  expect(screen.getByRole("button", { name: "Anthropic: $21.42" })).toBeDefined();
});

it("opens the tooltip with the per-model breakdown on hover", async () => {
  const user = userEvent.setup();
  render(ModelUsage, { props: { companies } });
  await user.hover(screen.getByRole("button", { name: "Anthropic: 3.42M" }));
  await nextTick();
  const tip = document.querySelector(".ui-muc__tip");
  expect(tip?.getAttribute("data-open")).toBe("");
  expect(screen.getByText("Claude Opus 5.5")).toBeDefined();
  expect(screen.getByText("Total")).toBeDefined();
});

it("lists the task breakdown across models", () => {
  render(ModelUsage, { props: { companies } });
  expect(screen.getByText("Tasks across all models")).toBeDefined();
  const list = screen.getByRole("list", { name: "Tasks across all models" });
  expect(list.textContent).toContain("Code");
});

it("reads an empty period out", () => {
  render(ModelUsage, {
    props: { companies: [{ id: "a", name: "Anthropic" }], title: "This week" },
  });
  expect(screen.getByText(/No usage this week/)).toBeDefined();
});

it("shows a flat change when the period matches the previous one", () => {
  render(ModelUsage, { props: { companies, previous: { tokens: 5870000 } } });
  const change = document.querySelector(".ui-muc__change");
  expect(change?.getAttribute("data-down")).toBeNull();
  expect(change?.textContent).toBe("0% since last week");
});
