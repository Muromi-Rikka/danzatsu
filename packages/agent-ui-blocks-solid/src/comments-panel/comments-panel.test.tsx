import { expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { CommentsPanel, type CommentsPanelProps, type PanelComment } from ".";

const MINUTE = 60000;

const comments: PanelComment[] = [
  {
    id: "1",
    author: { name: "Mara Lindqvist" },
    createdAt: Date.now() - 2 * MINUTE,
    text: "/edit Rename every “customers” to “members” on the pricing page.",
  },
  {
    id: "2",
    author: { name: "Jonas Weber" },
    createdAt: Date.now() - 5 * MINUTE,
    text: "Should we mention the launch discount in the hero too?",
  },
  {
    id: "3",
    author: { name: "Lena Hart" },
    createdAt: Date.now() - 11 * MINUTE,
    text: "The new illustrations look great on mobile.",
  },
  {
    id: "4",
    author: { name: "Theo Brandt" },
    createdAt: Date.now() - 18 * MINUTE,
    text: "/edit Shorten every FAQ answer to two sentences.",
  },
];

function mount(overrides: Partial<CommentsPanelProps> = {}) {
  const result = render(() => (
    <CommentsPanel comments={comments} currentUser={{ name: "Noah Keller" }} {...overrides} />
  ));
  flush();
  return result;
}

it("renders the tabs with the edits badge and the comment feed", () => {
  mount({ onClose: () => {} });
  expect(screen.getByRole("region", { name: "Comments" })).toBeDefined();
  const tabs = screen.getAllByRole("tab");
  expect(tabs.map((tab) => tab.getAttribute("aria-selected"))).toEqual(["true", "false", "false"]);
  expect(screen.getByText("2")).toBeDefined();
  expect(screen.getAllByText("/Edit")[0]).toBeDefined();
  expect(screen.getByText("The new illustrations look great on mobile.")).toBeDefined();
  expect(screen.getByRole("button", { name: "Close comments" })).toBeDefined();
});

it("filters to questions and edits", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(screen.getByRole("tab", { name: "Questions" }));
  flush();
  expect(screen.getByText("Should we mention the launch discount in the hero too?")).toBeDefined();
  expect(screen.queryByText("/Edit")).toBeNull();
  await user.click(screen.getByRole("tab", { name: /Edits/ }));
  flush();
  expect(screen.getByText("Shorten every FAQ answer to two sentences.")).toBeDefined();
  expect(screen.queryByText("The new illustrations look great on mobile.")).toBeNull();
});

it("runs an edit through the busy shimmer to Edit applied and back", async () => {
  const user = userEvent.setup();
  const { promise, resolve: resolveRun } = Promise.withResolvers<void>();
  const onRunEdit = vi.fn(() => promise);
  mount({ onRunEdit });
  await user.click(screen.getAllByRole("button", { name: "Run edit" })[0]!);
  flush();
  expect(onRunEdit).toHaveBeenCalled();
  expect(screen.getByText("Running…")).toBeDefined();
  resolveRun();
  await screen.findByText("Edit applied");
  await user.click(screen.getByRole("button", { name: "Undo" }));
  flush();
  expect(screen.getAllByText("Run edit")[0]).toBeDefined();
});

it("sorts oldest first from the menu", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(screen.getByRole("button", { name: "Sort comments" }));
  flush();
  await user.click(screen.getByRole("menuitemradio", { name: "Oldest first" }));
  flush();
  const names = screen.getAllByText(/Mara Lindqvist|Theo Brandt/);
  expect(names[0]!.textContent).toBe("Theo Brandt");
});

it("resolves a comment and strikes it through", async () => {
  const user = userEvent.setup();
  mount();
  const resolve = screen.getAllByRole("button", { name: "Resolve comment" })[0]!;
  await user.click(resolve);
  flush();
  expect(screen.getAllByRole("button", { name: "Reopen comment" }).length).toBe(1);
  const item = resolve.closest(".ui-cpc__item");
  expect(item?.getAttribute("data-resolved")).toBe("true");
});

it("adds a comment at the top from the composer", async () => {
  const user = userEvent.setup();
  const onAdd = vi.fn();
  mount({ onAdd });
  await user.type(screen.getByLabelText("Add a comment"), "Ship it Friday");
  flush();
  await user.click(screen.getByRole("button", { name: "Send comment" }));
  flush();
  expect(onAdd).toHaveBeenCalled();
  expect(screen.getByText("Ship it Friday")).toBeDefined();
  expect(screen.getByLabelText<HTMLInputElement>("Add a comment").value).toBe("");
});
