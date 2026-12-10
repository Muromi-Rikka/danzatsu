import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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
    render(
      <Command>
        <CommandInput aria-label="Search" />
        <CommandList>
          <CommandItem value="install">Install</CommandItem>
          <CommandShortcut>⌘I</CommandShortcut>
        </CommandList>
      </Command>,
    );
    const root = document.querySelector(".ui-command");
    expect(root).not.toBeNull();
    expect(screen.getByRole("combobox", { name: "Search" }).className).toBe("ui-command__input");
    expect(screen.getByRole("option", { name: /Install/, hidden: true }).className).toBe(
      "ui-command__item",
    );
  });

  it("drops ui- classes when unstyled", () => {
    render(
      <Command unstyled className="own">
        <CommandInput aria-label="Search" unstyled className="input-own" />
      </Command>,
    );
    const root = document.querySelector(".own");
    expect(root?.className).toBe("own");
    expect(screen.getByRole("combobox", { name: "Search" }).className).toBe("input-own");
  });

  it("filters commands and runs the highlighted one with Enter", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(
      <Command autoHighlight onAction={onAction}>
        <CommandInput aria-label="Search" placeholder="Type a command" />
        <CommandList>
          <CommandItem value="install">Install dependencies</CommandItem>
          <CommandItem value="build">Build project</CommandItem>
        </CommandList>
        <CommandEmpty>No results.</CommandEmpty>
      </Command>,
    );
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
    render(
      <Command onAction={onAction}>
        <CommandInput aria-label="Search" />
        <CommandList>
          <CommandItem value="install">Install dependencies</CommandItem>
          <CommandItem value="build">Build project</CommandItem>
        </CommandList>
      </Command>,
    );
    const input = screen.getByRole("combobox", { name: "Search" });
    await user.click(input);
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onAction).toHaveBeenCalled();
  });

  it("renders CommandDialog inside the dialog behavior", async () => {
    const user = userEvent.setup();
    render(
      <CommandDialog>
        <CommandInput aria-label="Search" />
        <CommandList>
          <CommandItem value="install">Install</CommandItem>
        </CommandList>
      </CommandDialog>,
    );
    await user.keyboard("{Escape}");
    expect(document.querySelector(".ui-command__dialog")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Search" })).toBeNull();
  });
});
