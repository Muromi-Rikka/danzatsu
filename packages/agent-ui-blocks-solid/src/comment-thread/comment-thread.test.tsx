import { expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { CommentThread, type CommentThreadProps, type ThreadMessage } from ".";

const MINUTE = 60000;

const messages: ThreadMessage[] = [
  {
    id: "m1",
    author: { name: "Lena Lindqvist" },
    createdAt: Date.now() - 3 * MINUTE,
    text: "/edit Rename every “customers” to “members” on the pricing page.",
  },
  {
    id: "m2",
    author: { name: "Atlas", assistant: true },
    createdAt: Date.now() - MINUTE,
    text: "",
    status: "Edit completed",
    details: ["Renamed 12 mentions in 3 sections", "Kept “customer support” as it is"],
  },
];

function mount(overrides: Partial<CommentThreadProps> = {}) {
  const result = render(() => (
    <CommentThread
      messages={messages}
      currentUser={{ name: "Lena Lindqvist" }}
      assistant={{ name: "Atlas", assistant: true }}
      {...overrides}
    />
  ));
  flush();
  return result;
}

it("renders the thread header with a formatted count and a close button", () => {
  mount({ onClose: () => {} });
  expect(screen.getByRole("region", { name: "Comment" })).toBeDefined();
  expect(screen.getByText("2 messages")).toBeDefined();
  expect(screen.getByRole("button", { name: "Close comment" })).toBeDefined();
});

it("shows the /edit command marked up and keeps the details folded", () => {
  mount();
  expect(screen.getByText("/edit")).toBeDefined();
  expect(
    screen.getByText("Rename every “customers” to “members” on the pricing page."),
  ).toBeDefined();
  expect(screen.getByText("Edit completed")).toBeDefined();
  const fold = screen.getByText("Renamed 12 mentions in 3 sections").closest(".ui-ctc__details");
  expect(fold?.getAttribute("inert")).not.toBeNull();
});

it("unfolds the status details and disables the toggle when there are none", async () => {
  const user = userEvent.setup();
  mount();
  const toggle = screen.getByRole("button", { name: /Edit completed/ });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  await user.click(toggle);
  flush();
  expect(screen.getByText("Kept “customer support” as it is")).toBeDefined();
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
});

it("appends the user reply and the assistant answer from onReply", async () => {
  const user = userEvent.setup();
  const onReply = vi.fn(() =>
    Promise.resolve<ThreadMessage>({
      id: "m3",
      author: { name: "Atlas", assistant: true },
      createdAt: Date.now(),
      text: "Renamed and shipped.",
      status: "Edit completed",
    }),
  );
  mount({ onReply });
  await user.type(screen.getByLabelText("Reply"), "Also fix the footer");
  await user.click(screen.getByRole("button", { name: "Send reply" }));
  expect(onReply).toHaveBeenCalledWith("Also fix the footer");
  await screen.findByText("Renamed and shipped.");
  expect(screen.getByText("4 messages")).toBeDefined();
});

it("shows the thinking indicator while the assistant reply is pending", async () => {
  const user = userEvent.setup();
  const { promise, resolve: resolveReply } = Promise.withResolvers<ThreadMessage>();
  const onReply = vi.fn(() => promise);
  mount({ onReply });
  await user.type(screen.getByLabelText("Reply"), "hi");
  await user.click(screen.getByRole("button", { name: "Send reply" }));
  expect(screen.getByLabelText("Atlas is thinking")).toBeDefined();
  expect(screen.getByText("Thinking…")).toBeDefined();
  resolveReply({ id: "m3", author: { name: "Atlas" }, createdAt: Date.now(), text: "Done." });
  await screen.findByText("Done.");
  expect(screen.queryByLabelText("Atlas is thinking")).toBeNull();
});

it("keeps the send disabled while the draft is empty", () => {
  mount();
  expect(screen.getByRole("button", { name: "Send reply" }).getAttribute("disabled")).toBe("");
});

it("drops the close button without onClose and the assistant hints without an assistant", () => {
  mount({ onClose: undefined, assistant: undefined });
  expect(screen.queryByRole("button", { name: "Close comment" })).toBeNull();
  const field = screen.getByLabelText<HTMLInputElement>("Reply");
  expect(field.placeholder).toBe("Add comment…");
});
