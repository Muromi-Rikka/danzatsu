import { expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { fireEvent, render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { ChatComposer, type ChatComposerProps } from ".";

function mount(overrides: Partial<ChatComposerProps> = {}) {
  const result = render(() => <ChatComposer {...overrides} />);
  flush();
  return result;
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
  const field = screen.getByLabelText<HTMLTextAreaElement>("Message");
  await user.type(field, "Hello there");
  flush();
  const send = screen.getByRole<HTMLButtonElement>("button", { name: "Send message" });
  expect(send.disabled).toBe(false);
  await user.click(send);
  flush();
  expect(onSend).toHaveBeenCalledWith("Hello there", { model: "auto" });
  expect(field.value).toBe("");
});

it("opens the model menu and switches models", async () => {
  const user = userEvent.setup();
  const onModelChange = vi.fn();
  mount({ onModelChange });
  await user.click(screen.getByRole("button", { name: /Model: Auto/ }));
  flush();
  const listbox = screen.getByRole("listbox", { name: "Select a model" });
  expect(listbox.closest<HTMLElement>(".ui-ccc__menu")?.getAttribute("data-open")).toBe("true");
  await user.click(screen.getByRole("option", { name: "GPT-5" }));
  flush();
  expect(onModelChange).toHaveBeenCalled();
  expect(screen.getByRole("button", { name: /Model: GPT-5/ })).toBeDefined();
});

it("switches the approval mode and keeps its tone", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(screen.getByRole("button", { name: /^Request approval/ }));
  flush();
  await user.click(screen.getByRole("option", { name: /Full access/ }));
  flush();
  const button = screen.getByRole("button", { name: /^Full access/ });
  expect(button).toBeDefined();
  expect(button.getAttribute("data-tone")).toBe("alert");
});

it("toggles plan mode from the add menu", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(screen.getByRole("button", { name: "Add" }));
  flush();
  await user.click(screen.getByRole("menuitemcheckbox", { name: /Plan mode/ }));
  flush();
  expect(screen.getByRole("button", { name: "Add" })).toBeDefined();
});

it("picks a folder and shows it on the foot row", async () => {
  const user = userEvent.setup();
  const onFolderChange = vi.fn();
  mount({ onFolderChange });
  await user.click(screen.getByRole("button", { name: /Work in a folder/ }));
  flush();
  await user.click(screen.getByRole("option", { name: "Brand assets" }));
  flush();
  expect(onFolderChange).toHaveBeenCalledWith("Brand assets");
  expect(screen.getAllByText("Brand assets").length).toBeGreaterThanOrEqual(1);
});

it("connects an app and reports the count", async () => {
  const user = userEvent.setup();
  const onAppsChange = vi.fn();
  mount({ onAppsChange, connectedApps: [] });
  await user.click(screen.getByRole("button", { name: /Connect apps/ }));
  flush();
  await user.click(screen.getByRole("menuitemcheckbox", { name: /^Slack/ }));
  flush();
  expect(onAppsChange).toHaveBeenCalledWith(["slack"]);
});

it("runs simulated dictation into the draft", async () => {
  vi.useFakeTimers();
  mount();
  fireEvent.click(screen.getByRole("button", { name: "Voice input" }));
  flush();
  expect(screen.getByRole("button", { name: "Discard recording" })).toBeDefined();
  vi.advanceTimersByTime(2200);
  flush();
  expect(document.querySelector(".ui-ccc__heard")?.textContent).toContain("Draft a short update");
  vi.useRealTimers();
});

it("announces the send in the live region", async () => {
  const user = userEvent.setup();
  mount();
  await user.type(screen.getByLabelText("Message"), "Hi");
  flush();
  await user.click(screen.getByRole("button", { name: "Send message" }));
  flush();
  expect(screen.getByText("Message sent.")).toBeDefined();
});
