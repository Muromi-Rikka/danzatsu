import { expect, it, vi } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
import { ModelPicker, type ModelPickerProps, type PickerModel } from ".";

const models: PickerModel[] = [
  {
    id: "opus",
    name: "Opus 5.5",
    description: "Hardest problems",
    speed: 2,
    quality: 5,
    cost: 5,
    latencyMs: 2100,
    pricePerM: 25,
  },
  {
    id: "sonnet",
    name: "Sonnet 5.5",
    description: "Everyday work",
    speed: 4,
    quality: 4,
    cost: 3,
    latencyMs: 900,
    pricePerM: 15,
  },
  { id: "auto", name: "Auto", description: "Picks per message" },
];

function mount(overrides: Partial<ModelPickerProps> = {}) {
  return render(ModelPicker, {
    props: { models, defaultValue: "sonnet", defaultOpen: true, ...overrides },
  });
}

it("renders the trigger with the selected model", () => {
  const { container } = mount({ defaultOpen: false });
  const trigger = screen.getByRole("button", { name: /Model: Sonnet 5.5/ });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(container.querySelector(".ui-mdpc__pop")?.getAttribute("inert")).not.toBeNull();
});

it("lists the models with meters and marks the selected one", () => {
  mount();
  expect(screen.getByRole("listbox", { name: "Model" })).toBeDefined();
  expect(
    screen
      .getByRole("option", {
        name: "Opus 5.5, Hardest problems. Speed 2, quality 5, cost 5 of 5",
      })
      .getAttribute("aria-selected"),
  ).toBe("false");
  expect(screen.getByRole("option", { name: /^Sonnet 5.5/ }).getAttribute("aria-selected")).toBe(
    "true",
  );
  expect(document.querySelectorAll(".ui-mdpc__seg[data-on]").length).toBe(23); // 2+5+5 + 4+4+3
  expect(screen.getByText("Varies")).toBeDefined();
});

it("picks a model with the pointer and announces the change", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  mount({ onChange });
  await user.click(screen.getByRole("option", { name: /^Opus 5.5/ }));
  await nextTick();
  expect(onChange).toHaveBeenCalledWith("opus");
  expect(
    screen.getByRole("button", { name: /Model: Opus 5.5/ }).getAttribute("aria-expanded"),
  ).toBe("false");
});

it("moves through the listbox with the keyboard", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  mount({ onChange, defaultOpen: false });
  const trigger = screen.getByRole("button", { name: /Model: Sonnet 5.5/ });
  await user.click(trigger);
  await nextTick();
  const list = screen.getByRole("listbox", { name: "Model" });
  list.focus();
  await user.keyboard("{ArrowDown}");
  await nextTick();
  expect(list.getAttribute("aria-activedescendant")).toContain("opt-2");
  await user.keyboard("{Enter}");
  expect(onChange).toHaveBeenCalledWith("auto");
});

it("toggles extended thinking and unfolds the effort control", async () => {
  const user = userEvent.setup();
  const onThinkingChange = vi.fn();
  mount({ onThinkingChange });
  const thinking = screen.getByRole("switch", { name: "Extended thinking" });
  expect(thinking.getAttribute("aria-checked")).toBe("false");
  await user.click(thinking);
  await nextTick();
  expect(onThinkingChange).toHaveBeenCalledWith(true);
  expect(thinking.getAttribute("aria-checked")).toBe("true");
  const effortGroup = screen.getByRole("radiogroup", { name: "Effort" });
  expect(effortGroup).toBeDefined();
  const high = screen.getByRole("radio", { name: "High" });
  expect(high.getAttribute("aria-checked")).toBe("false");
  await user.click(high);
  await nextTick();
  expect(high.getAttribute("aria-checked")).toBe("true");
});

it("toggles web search and shows its caption on hover", async () => {
  const user = userEvent.setup();
  const onWebSearchChange = vi.fn();
  mount({ onWebSearchChange });
  const search = screen.getByRole("switch", { name: "Web search" });
  await user.click(search);
  await nextTick();
  expect(onWebSearchChange).toHaveBeenCalledWith(true);
  expect(document.querySelector(".ui-mdpc__caption")?.textContent).toContain(
    "Looks things up on the web when it helps",
  );
});

it("closes on Escape and returns focus to the trigger", async () => {
  const user = userEvent.setup();
  mount();
  screen.getByRole("listbox", { name: "Model" }).focus();
  await user.keyboard("{Escape}");
  await nextTick();
  const trigger = screen.getByRole("button", { name: /Model: Sonnet 5.5/ });
  expect(trigger.getAttribute("aria-expanded")).toBe("false");
  expect(trigger).toHaveFocus();
});

it("describes the selected model's latency and price in the foot", () => {
  mount({ defaultThinking: true, defaultEffort: "high" });
  const caption = document.querySelector(".ui-mdpc__caption");
  expect(caption?.textContent).toContain("first token");
  expect(caption?.textContent).toContain("/ M tokens");
});

it("shows the empty state without models", () => {
  mount({ models: [] });
  expect(screen.getByText("No models available")).toBeDefined();
});

it("lights the row and points the list on the storyboard's synthetic pointerover", async () => {
  mount();
  const list = screen.getByRole("listbox", { name: "Model" });
  const row = screen.getByRole("option", { name: /^Opus 5.5/ });
  expect(row.hasAttribute("data-active")).toBe(false);
  row.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
  await nextTick();
  expect(row.hasAttribute("data-active")).toBe(true);
  expect(list.hasAttribute("data-pointing")).toBe(true);
  row.dispatchEvent(
    new PointerEvent("pointerout", {
      bubbles: true,
      pointerType: "mouse",
      relatedTarget: document.querySelector(".ui-mdpc__settings"),
    }),
  );
  await nextTick();
  expect(list.hasAttribute("data-pointing")).toBe(false);
});

it("remakes the name swap when the model changes so the entry animation replays", async () => {
  const user = userEvent.setup();
  mount();
  const item = (): Element | null =>
    document.querySelector(".ui-mdpc__name .ui-mdpc__swap-item:not([data-out])");
  const before = item();
  await user.click(screen.getByRole("option", { name: /^Opus 5.5/ }));
  await nextTick();
  const after = item();
  expect(after).not.toBe(before);
  expect(after?.textContent).toBe("Opus 5.5");
  expect(document.querySelector(".ui-mdpc__name .ui-mdpc__swap-item[data-out]")?.textContent).toBe(
    "Sonnet 5.5",
  );
});

it("mounts a fresh check on the picked option so its entry animation replays", async () => {
  const user = userEvent.setup();
  mount();
  const selectedCheck = '.ui-mdpc__option[aria-selected="true"] .ui-mdpc__check';
  const before = document.querySelector(selectedCheck);
  await user.click(screen.getByRole("option", { name: /^Opus 5.5/ }));
  await nextTick();
  const after = document.querySelector(selectedCheck);
  expect(after).not.toBe(before);
  expect(document.querySelectorAll(".ui-mdpc__check")).toHaveLength(1);
  expect(
    screen.getByRole("option", { name: /^Sonnet 5.5/ }).querySelector(".ui-mdpc__check"),
  ).toBeNull();
});

it("keeps a controlled open prop closed until the parent changes it", async () => {
  const user = userEvent.setup();
  const onOpenChange = vi.fn();
  mount({ open: false, onOpenChange });
  await user.click(screen.getByRole("button", { name: /Model: Sonnet 5.5/ }));
  await nextTick();
  expect(onOpenChange).toHaveBeenCalledWith(true);
  expect(
    screen.getByRole("button", { name: /Model: Sonnet 5.5/ }).getAttribute("aria-expanded"),
  ).toBe("false");
});

it("keeps a controlled value and reports the picked id", async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  mount({ value: "opus", onChange });
  await user.click(screen.getByRole("option", { name: /^Auto/ }));
  await nextTick();
  expect(onChange).toHaveBeenCalledWith("auto");
  expect(
    screen.getByRole("button", { name: /Model: Opus 5.5/ }).getAttribute("aria-expanded"),
  ).toBe("false");
});
