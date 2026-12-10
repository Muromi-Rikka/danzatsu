import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen, waitFor } from "@solidjs/testing-library";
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
    render(() => (
      <Command>
        <CommandInput aria-label="Search" />
        <CommandList>
          <CommandItem value="install">Install</CommandItem>
          <CommandShortcut>⌘I</CommandShortcut>
        </CommandList>
      </Command>
    ));
    flush();
    expect(document.querySelector(".ui-command")).not.toBeNull();
    expect(screen.getByRole("combobox", { name: "Search" }).className).toBe("ui-command__input");
    expect(screen.getByRole("option", { name: /Install/, hidden: true }).className).toBe(
      "ui-command__item",
    );
  });

  it("drops ui- classes when unstyled", () => {
    render(() => (
      <Command unstyled class="own">
        <CommandInput aria-label="Search" unstyled class="input-own" />
      </Command>
    ));
    flush();
    expect(document.querySelector(".own")?.className).toBe("own");
    expect(screen.getByRole("combobox", { name: "Search" }).className).toBe("input-own");
  });

  it("filters commands and runs the highlighted one with Enter", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(() => (
      <Command autoHighlight onAction={onAction}>
        <CommandInput aria-label="Search" placeholder="Type a command" />
        <CommandList>
          <CommandItem value="install">Install dependencies</CommandItem>
          <CommandItem value="build">Build project</CommandItem>
        </CommandList>
        <CommandEmpty>No results.</CommandEmpty>
      </Command>
    ));
    flush();
    const input = screen.getByRole("combobox", { name: "Search" });
    await user.click(input);
    await user.type(input, "install");
    await user.keyboard("{Enter}");
    await waitFor(() => expect(onAction).toHaveBeenCalled());
    expect(onAction.mock.calls[0]?.[0]).toBe("install");
  });

  it("moves the highlight with arrow keys and runs it", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    render(() => (
      <Command onAction={onAction}>
        <CommandInput aria-label="Search" />
        <CommandList>
          <CommandItem value="install">Install dependencies</CommandItem>
          <CommandItem value="build">Build project</CommandItem>
        </CommandList>
      </Command>
    ));
    flush();
    const input = screen.getByRole("combobox", { name: "Search" });
    await user.click(input);
    await user.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    await waitFor(() => expect(onAction).toHaveBeenCalled());
  });

  it("renders CommandDialog inside the dialog behavior", async () => {
    const user = userEvent.setup();
    render(() => (
      <CommandDialog>
        <CommandInput aria-label="Search" />
        <CommandList>
          <CommandItem value="install">Install</CommandItem>
        </CommandList>
      </CommandDialog>
    ));
    flush();
    await user.keyboard("{Escape}");
    expect(document.querySelector(".ui-command__dialog")).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Search" })).toBeNull();
  });

  it("mounts the dialog content when the controlled open prop turns true", async () => {
    const [open, setOpen] = createSignal(false);
    render(() => (
      <CommandDialog open={open()} onOpenChange={setOpen}>
        <CommandInput aria-label="Search" />
      </CommandDialog>
    ));
    flush();
    setOpen(true);
    flush();
    await waitFor(() => expect(document.querySelector(".ui-command__dialog")).not.toBeNull());
  });
});
