import { describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "./command";

describe("Command", () => {
  it("renders the root, input, list and item classes", () => {
    render(Command, {
      slots: {
        default: () => [
          h(CommandInput, { "aria-label": "Search" }),
          h(CommandList, null, () => [
            h(CommandItem, { value: "install" }, () => "Install"),
            h(CommandShortcut, null, () => "⌘I"),
          ]),
        ],
      },
    });
    const root = document.querySelector(".ui-command");
    expect(root).not.toBeNull();
    expect(screen.getByRole("combobox", { name: "Search" }).className).toBe("ui-command__input");
    expect(screen.getByRole("option", { name: /Install/, hidden: true }).className).toBe(
      "ui-command__item",
    );
  });

  it("drops ui- classes when unstyled", () => {
    render(Command, {
      props: { unstyled: true, className: "own" },
      slots: {
        default: () => [
          h(CommandInput, { "aria-label": "Search", unstyled: true, className: "input-own" }),
        ],
      },
    });
    const root = document.querySelector(".own");
    expect(root?.className).toBe("own");
    expect(screen.getByRole("combobox", { name: "Search" }).className).toBe("input-own");
  });

  it("filters commands and runs the highlighted one with Enter", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(Command, {
      props: { autoHighlight: true, onAction },
      slots: {
        default: () => [
          h(CommandInput, { "aria-label": "Search", placeholder: "Type a command" }),
          h(CommandList, null, () => [
            h(CommandItem, { value: "install" }, () => "Install dependencies"),
            h(CommandItem, { value: "build" }, () => "Build project"),
          ]),
          h(CommandEmpty, null, () => "No results."),
        ],
      },
    });
    const input = screen.getByRole("combobox", { name: "Search" });
    await user.click(input);
    await user.type(input, "install");
    await user.keyboard("{Enter}");
    expect(onAction).toHaveBeenCalled();
    expect(onAction.mock.calls[0]?.[0]).toBe("install");
  });

  it("moves the highlight with arrow keys and runs it", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(Command, {
      props: { onAction },
      slots: {
        default: () => [
          h(CommandInput, { "aria-label": "Search" }),
          h(CommandList, null, () => [
            h(CommandItem, { value: "install" }, () => "Install dependencies"),
            h(CommandItem, { value: "build" }, () => "Build project"),
          ]),
        ],
      },
    });
    const input = screen.getByRole("combobox", { name: "Search" });
    await user.click(input);
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onAction).toHaveBeenCalled();
  });

  it("renders CommandDialog inside the dialog behavior", async () => {
    const user = userEvent.setup();
    render(CommandDialog, {
      slots: {
        default: () => [
          h(CommandInput, { "aria-label": "Search" }),
          h(CommandList, null, () => [h(CommandItem, { value: "install" }, () => "Install")]),
        ],
      },
    });
    await user.keyboard("{Escape}");
    expect(document.querySelector(".ui-command__dialog")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Search" })).toBeNull();
  });
});
