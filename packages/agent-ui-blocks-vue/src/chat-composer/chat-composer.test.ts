import { expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { nextTick } from "vue";
import { ChatComposer } from ".";

function mount(overrides: Record<string, unknown> = {}) {
  return render(ChatComposer, { props: overrides });
}

it("renders the composer with model, approval and foot rows", () => {
  mount();
  expect(screen.getByRole("button", { name: /Model: Auto/ })).toBeDefined();
  expect(screen.getByRole("button", { name: /^Request approval/ })).toBeDefined();
  expect(screen.getByRole("button", { name: /Work in a folder/ })).toBeDefined();
  expect(screen.getByText("Connect apps")).toBeDefined();
  expect(screen.getByLabelText("Message")).toBeDefined();
});

it("sends the draft and clears the field", async () => {
  const user = userEvent.setup();
  const onSend = vi.fn();
  mount({ onSend });
  const field = screen.getByLabelText("Message") as HTMLTextAreaElement;
  await user.type(field, "Hello there");
  const send = screen.getByRole<HTMLButtonElement>("button", { name: "Send message" });
  expect(send.disabled).toBe(false);
  await user.click(send);
  expect(onSend).toHaveBeenCalledWith("Hello there", { model: "auto" });
  expect(field.value).toBe("");
});

it("opens the model menu and switches models", async () => {
  const user = userEvent.setup();
  const onModelChange = vi.fn();
  mount({ onModelChange });
  await user.click(screen.getByRole("button", { name: /Model: Auto/ }));
  const listbox = screen.getByRole("listbox", { name: "Select a model" });
  expect(listbox.closest(".ui-ccc__menu")?.getAttribute("data-open")).toBe("true");
  await user.click(screen.getByRole("option", { name: "GPT-5" }));
  expect(onModelChange).toHaveBeenCalled();
  expect(screen.getByRole("button", { name: /Model: GPT-5/ })).toBeDefined();
});

it("places the model menu again after its close beat, not only before it", async () => {
  const user = userEvent.setup();
  mount();
  const panel = document.querySelector<HTMLElement>(
    '.ui-ccc__menu-panel[aria-label="Select a model"]',
  )!;
  const menu = panel.closest<HTMLElement>(".ui-ccc__menu")!;
  Object.defineProperty(panel, "offsetHeight", {
    configurable: true,
    get: () => (menu.style.display === "none" ? 0 : 200),
  });
  Object.defineProperty(panel, "offsetWidth", { configurable: true, get: () => 206 });
  const trigger = screen.getByRole("button", { name: /Model: Auto/ });
  await user.click(trigger);
  await user.click(screen.getByRole("option", { name: "GPT-5" }));
  await new Promise((resolve) => setTimeout(resolve, 420));
  expect(menu.style.display).toBe("none");
  await user.click(trigger);
  await nextTick();
  expect(Number.parseFloat(panel.style.maxHeight)).toBeGreaterThan(0);
});

it("switches the approval mode and keeps its tone", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(screen.getByRole("button", { name: /^Request approval/ }));
  await user.click(screen.getByRole("option", { name: /Full access/ }));
  const button = screen.getByRole("button", { name: /^Full access/ });
  expect(button).toBeDefined();
  expect(button.getAttribute("data-tone")).toBe("alert");
});

it("toggles plan mode from the add menu", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(screen.getByRole("button", { name: "Add" }));
  await user.click(screen.getByRole("menuitemcheckbox", { name: /Plan mode/ }));
  expect(screen.getByRole("button", { name: "Add" })).toBeDefined();
});

it("picks a folder and shows it on the foot row", async () => {
  const user = userEvent.setup();
  const onFolderChange = vi.fn();
  mount({ onFolderChange });
  await user.click(screen.getByRole("button", { name: /Work in a folder/ }));
  await user.click(screen.getByRole("option", { name: "Brand assets" }));
  expect(onFolderChange).toHaveBeenCalledWith("Brand assets");
  expect(screen.getAllByText("Brand assets").length).toBeGreaterThanOrEqual(1);
});

it("connects an app and reports the count", async () => {
  const user = userEvent.setup();
  const onAppsChange = vi.fn();
  mount({ onAppsChange, connectedApps: [] });
  await user.click(screen.getByRole("button", { name: /Connect apps/ }));
  await user.click(screen.getByRole("menuitemcheckbox", { name: /^Slack/ }));
  expect(onAppsChange).toHaveBeenCalledWith(["slack"]);
});

it("runs simulated dictation into the draft", async () => {
  vi.useFakeTimers();
  mount();
  await fireEvent.click(screen.getByRole("button", { name: "Voice input" }));
  expect(screen.getByRole("button", { name: "Discard recording" })).toBeDefined();
  await vi.advanceTimersByTimeAsync(2200);
  await nextTick();
  expect(document.querySelector(".ui-ccc__heard")?.textContent).toContain("Draft a short update");
  vi.useRealTimers();
});

it("announces the send in the live region", async () => {
  const user = userEvent.setup();
  mount();
  await user.type(screen.getByLabelText("Message"), "Hi");
  await user.click(screen.getByRole("button", { name: "Send message" }));
  expect(screen.getByText("Message sent.")).toBeDefined();
});
