/* oxlint-disable typescript/no-unnecessary-type-assertion */

import { expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { MessageActions, MessageText, type MessageActionsProps } from ".";
import { renderWithProps } from "../test-utils";

function mount(overrides: Partial<MessageActionsProps> = {}) {
  const result = render(() => <MessageActions versions={3} {...overrides} />);
  flush();
  return result;
}

const foldOf = (): Element | null =>
  screen.getByRole("group", { name: "Versions" }).closest(".ui-mac__versions");

it("renders the four default actions with their own names", () => {
  mount();
  for (const name of ["Copy message", "Regenerate response", "Good response", "Read aloud"]) {
    expect(screen.getByRole("button", { name })).toBeDefined();
  }
  expect(screen.getByRole("group", { name: "Message actions" })).toBeDefined();
});

it("keeps the version switcher folded until there are two versions", () => {
  const { rerender } = renderWithProps((props) => <MessageActions {...props()} />, {
    versions: 1,
  } as Partial<MessageActionsProps>);
  flush();
  expect(foldOf()?.getAttribute("data-open")).toBe(null);
  rerender({ versions: 3 });
  expect(foldOf()?.getAttribute("data-open")).toBe("");
  expect(screen.getByLabelText("Version 3 of 3")).toBeDefined();
});

it("steps through versions with the arrows and reports the pick", async () => {
  const user = userEvent.setup();
  const onVersionChange = vi.fn();
  mount({ versions: 3, onVersionChange });
  await user.click(screen.getByRole("button", { name: "Previous version" }));
  flush();
  expect(onVersionChange).toHaveBeenCalledWith(1);
  expect(screen.getByLabelText("Version 2 of 3")).toBeDefined();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Previous version" }).disabled).toBe(
    false,
  );
});

it("copies the text and flashes the check", async () => {
  const user = userEvent.setup();
  const onCopy = vi.fn();
  mount({ text: "Hello there", onCopy });
  await user.click(screen.getByRole("button", { name: "Copy message" }));
  flush();
  expect(onCopy).toHaveBeenCalledWith("Hello there");
  expect(screen.getByRole("button", { name: "Copied" }).getAttribute("data-done")).toBe("");
  expect(screen.getByText("Copied", { selector: ".ui-mac__sr" })).toBeDefined();
});

it("unfolds the feedback row on thumbs down and sends the picked reason", async () => {
  const user = userEvent.setup();
  const onFeedback = vi.fn();
  mount({ onFeedback });
  const down = screen.getByRole("button", { name: "Bad response" });
  await user.click(down);
  flush();
  expect(down.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText("What went wrong?")).toBeDefined();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Send" }).disabled).toBe(true);

  await user.click(screen.getByRole("button", { name: "Too long" }));
  flush();
  await user.click(screen.getByRole("button", { name: "Send" }));
  flush();
  expect(onFeedback).toHaveBeenNthCalledWith(1, "down");
  expect(onFeedback).toHaveBeenNthCalledWith(2, "down", "Too long");
  expect(screen.getByText("Thanks!")).toBeDefined();
});

it("takes a vote back and reports the null pick", async () => {
  const user = userEvent.setup();
  const onFeedback = vi.fn();
  mount({ onFeedback });
  const up = screen.getByRole("button", { name: "Good response" });
  await user.click(up);
  flush();
  expect(onFeedback).toHaveBeenCalledWith("up");
  await user.click(up);
  flush();
  expect(onFeedback).toHaveBeenLastCalledWith(null);
});

it("sends the typed words when the Other reason is picked", async () => {
  const user = userEvent.setup();
  const onFeedback = vi.fn();
  mount({ onFeedback });
  await user.click(screen.getByRole("button", { name: "Bad response" }));
  flush();
  await user.click(screen.getByRole("button", { name: "Other" }));
  flush();
  const field = screen.getByLabelText("What went wrong, in your words");
  await user.type(field, "Made it up");
  flush();
  await user.type(field, "{Enter}");
  flush();
  expect(onFeedback).toHaveBeenLastCalledWith("down", "Made it up");
});

it("escapes the feedback row and puts focus back on thumbs down", async () => {
  const user = userEvent.setup();
  mount();
  await user.click(screen.getByRole("button", { name: "Bad response" }));
  flush();
  // The row's Escape works from inside the panel – pick a reason to move focus in.
  await user.click(screen.getByRole("button", { name: "Too long" }));
  flush();
  await user.keyboard("{Escape}");
  flush();
  const down = screen.getByRole("button", { name: "Bad response" });
  expect(down.getAttribute("aria-expanded")).toBe("false");
  expect(down).toHaveFocus();
});

it("crossfades the message text between versions", () => {
  const { rerender } = renderWithProps(
    (props) => <MessageText version={props().version}>{props().children}</MessageText>,
    { version: 0, children: "First words" },
  );
  flush();
  expect(screen.getByText("First words")).toBeDefined();
  rerender({ version: 1, children: "Second words" });
  expect(screen.getByText("Second words")).toBeDefined();
});
