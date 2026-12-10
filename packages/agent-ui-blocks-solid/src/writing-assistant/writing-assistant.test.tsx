import { expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { WritingAssistant } from ".";

function mount(overrides: Partial<Parameters<typeof WritingAssistant>[0]> = {}) {
  return render(() => <WritingAssistant speech="simulate" {...overrides} />);
}

it("opens on the welcome view with greeting and suggestion chips", () => {
  mount();
  expect(screen.getByText("What should we write?")).toBeDefined();
  for (const chip of ["Polish my email", "Make it shorter", "Fix the tone", "Draft a reply"]) {
    expect(screen.getByRole("button", { name: chip })).toBeDefined();
  }
  expect(screen.getByLabelText("Message")).toBeDefined();
  expect(screen.getByRole("button", { name: "Dictate" })).toBeDefined();
});

it("sends a message and streams the sample writer's reply word by word", async () => {
  const user = userEvent.setup();
  const respond = vi.fn(() => "One two three four five.");
  mount({ respond });
  await user.type(screen.getByLabelText("Message"), "Fix the tone");
  await user.keyboard("{Enter}");
  expect(screen.getByText("Fix the tone")).toBeDefined();
  expect(respond).toHaveBeenCalledWith("Fix the tone");
  // The reply streams in word by word before settling on the full text.
  await screen.findByText("One two");
  await screen.findByText("One two three four five.");
  expect(screen.queryByLabelText("Writing")).toBeNull();
  expect(screen.getByLabelText<HTMLInputElement>("Message").value).toBe("");
});

it("answers a suggestion chip with its own canned reply", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(screen.getByRole("button", { name: "Fix the tone" }));
  flush();
  expect(
    await screen.findByText(
      "I softened the opening and swapped the direct ask for a question, so it sounds friendly but still clear about the deadline.",
    ),
  ).toBeDefined();
});

it("shows the writing shimmer while waiting for the reply", async () => {
  const user = userEvent.setup();
  const { promise, resolve: resolveReply } = Promise.withResolvers<string>();
  const respond = vi.fn(() => promise);
  mount({ respond });
  await user.type(screen.getByLabelText("Message"), "Hi");
  await user.keyboard("{Enter}");
  expect(screen.getByText("Writing…")).toBeDefined();
  resolveReply("Done.");
  await screen.findByText("Done.");
});

it("runs simulated dictation into the field and sends it", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(screen.getByRole("button", { name: "Dictate" }));
  flush();
  expect(screen.getByRole("button", { name: "Stop dictation" }).getAttribute("aria-pressed")).toBe(
    "true",
  );
  await vi.waitFor(
    () => {
      expect(screen.getByLabelText<HTMLInputElement>("Message").value).toBe(
        "Write a friendly reminder that the report is due on Friday",
      );
    },
    { timeout: 4000 },
  );
});

it("starts a new chat and returns to the welcome view", async () => {
  const user = userEvent.setup();
  mount({ respond: () => "Sure." });
  await user.type(screen.getByLabelText("Message"), "Hi");
  await user.keyboard("{Enter}");
  await screen.findByText("Sure.");
  const fresh = screen.getByRole("button", { name: "New chat" });
  expect(fresh.getAttribute("tabindex")).toBe("0");
  await user.click(fresh);
  expect(screen.getByText("What should we write?")).toBeDefined();
});
