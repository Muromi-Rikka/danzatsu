import { expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { PromptLibrary, type PromptLibraryProps, type PromptTemplate } from ".";

const templates: PromptTemplate[] = [
  {
    id: "meeting",
    title: "Summarize a meeting",
    category: "Notes",
    body: "Summarize the meeting below for {audience} in under {length}. Lead with the decisions, then list open questions about {topic}.",
    variables: {
      audience: { description: "Who reads the summary" },
      length: { description: "How long it may be", default: "150 words" },
      topic: { description: "What the open questions are about" },
    },
  },
  {
    id: "release",
    title: "Write release notes",
    category: "Product",
    body: "Write release notes for {product} {version} for {audience}.",
    variables: {
      product: { description: "Name of the product" },
      version: { description: "Version number" },
      audience: { description: "Who reads the notes" },
    },
  },
];

function mount(overrides: Partial<PromptLibraryProps> = {}) {
  const result = render(() => <PromptLibrary templates={templates} {...overrides} />);
  flush();
  return result;
}

it("renders the template list with categories and the editor panel", () => {
  mount();
  expect(screen.getByRole("group", { name: "Prompts" })).toBeDefined();
  expect(screen.getAllByRole("option").length).toBe(2);
  expect(
    screen.getByRole("option", { name: /Summarize a meeting/ }).getAttribute("aria-selected"),
  ).toBe("true");
  expect(screen.getByText("1 of 3 filled")).toBeDefined();
  expect(screen.getByPlaceholderText("audience")).toBeDefined();
});

it("pre-fills defaults and shows the preview with holes", () => {
  mount();
  expect(screen.getByLabelText<HTMLInputElement>("length – How long it may be").value).toBe(
    "150 words",
  );
  const preview = screen.getByRole("region", { name: "Preview" });
  expect(preview.textContent).toContain("{audience}");
  expect(preview.textContent).toContain("150 words");
});

it("fills tokens and enables Use once every variable is set", async () => {
  const user = userEvent.setup();
  const onUse = vi.fn();
  mount({ onUse });
  const useButton = screen.getByTitle("Use prompt");
  expect(useButton.getAttribute("aria-disabled")).toBe("true");
  await user.type(screen.getByPlaceholderText("audience"), "the design team");
  await user.type(screen.getByPlaceholderText("topic"), "the onboarding flow");
  flush();
  expect(useButton.getAttribute("aria-disabled")).toBe("false");
  await user.click(useButton);
  flush();
  expect(onUse).toHaveBeenCalledTimes(1);
  const [prompt] = onUse.mock.calls[0]!;
  expect(prompt).toContain("for the design team");
  expect(prompt).not.toContain("{audience}");
  expect(prompt).toContain("150 words");
});

it("keeps overrides per template when switching", async () => {
  const user = userEvent.setup();
  mount();
  await user.type(screen.getByPlaceholderText("audience"), "the board");
  await user.click(screen.getByRole("option", { name: /Write release notes/ }));
  flush();
  expect(screen.getByText("0 of 3 filled")).toBeDefined();
  await user.click(screen.getByRole("option", { name: /Summarize a meeting/ }));
  flush();
  expect(screen.getByLabelText<HTMLInputElement>("audience – Who reads the summary").value).toBe(
    "the board",
  );
});

it("filters the list by search and clears on Escape", async () => {
  const user = userEvent.setup();
  mount();
  const field = screen.getByLabelText<HTMLInputElement>("Search templates");
  await user.type(field, "release");
  flush();
  expect(screen.getAllByRole("option").length).toBe(1);
  await user.type(field, "{Escape}");
  flush();
  expect(field.value).toBe("");
  expect(screen.getAllByRole("option").length).toBe(2);
});

it("copies the composed prompt", async () => {
  const user = userEvent.setup();
  const onCopy = vi.fn();
  mount({ onCopy });
  await user.click(screen.getByLabelText("Copy prompt"));
  flush();
  expect(onCopy).toHaveBeenCalledTimes(1);
  expect(onCopy.mock.calls[0]![0]).toContain("{audience}");
  expect(screen.getByText("Copied to clipboard")).toBeDefined();
});

it("moves through the listbox with the keyboard", async () => {
  const user = userEvent.setup();
  mount();
  const list = screen.getByRole("listbox", { name: "Templates" });
  list.focus();
  await user.keyboard("{ArrowDown}");
  flush();
  expect(
    screen.getByRole("option", { name: /Write release notes/ }).getAttribute("aria-selected"),
  ).toBe("true");
  await user.keyboard("{Home}");
  flush();
  expect(
    screen.getByRole("option", { name: /Summarize a meeting/ }).getAttribute("aria-selected"),
  ).toBe("true");
});

it("sizes the moving highlight in pixels to the selected row", async () => {
  const user = userEvent.setup();
  const { container } = mount();
  const options = [...container.querySelectorAll<HTMLElement>(".ui-plic__option")];
  options.forEach((option, at) => {
    Object.defineProperty(option, "offsetTop", { configurable: true, value: at * 34 });
    Object.defineProperty(option, "offsetHeight", { configurable: true, value: 32 });
  });
  await user.click(options[1]!);
  flush();
  const glide = container.querySelector<HTMLElement>(".ui-plic__glide")!;
  expect(glide.style.height).toBe("32px");
  expect(glide.style.transform).toBe("translateY(34px)");
});

it("shows the composed token count on the first paint, not a tween from zero", () => {
  mount();
  expect(screen.getByText("~32 tokens")).toBeDefined();
});

it("recreates the editor panel and crossfades the caption on a swap", async () => {
  const user = userEvent.setup();
  const { container } = mount();
  const panel = container.querySelector(".ui-plic__main .ui-plic__panel:not([data-out])");
  const caption = container.querySelector(".ui-plic__swap-item:not([data-out])");

  await user.click(screen.getByRole("option", { name: /Write release notes/ }));
  flush();

  const next = container.querySelector(".ui-plic__main .ui-plic__panel:not([data-out])");
  expect(next).not.toBe(panel);
  expect(container.contains(panel)).toBe(false);
  expect(
    container.querySelector(".ui-plic__main .ui-plic__panel[data-out]")?.textContent,
  ).toContain("Summarize a meeting");

  await user.click(screen.getByLabelText("Copy prompt"));
  flush();

  const nextCaption = container.querySelector(".ui-plic__swap-item:not([data-out])");
  expect(nextCaption).not.toBe(caption);
  expect(nextCaption?.textContent).toContain("Copied to clipboard");
  expect(container.querySelector(".ui-plic__swap-item[data-out]")?.textContent).toContain("tokens");
});
