import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { fireEvent, render, screen, waitFor, within } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "./dropdown-menu";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

function renderMenu(onAction = vi.fn()) {
  return render(() => (
    <DropdownMenu onAction={onAction}>
      <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>File</DropdownMenuLabel>
        <DropdownMenuItem value="rename">Rename</DropdownMenuItem>
        <DropdownMenuItem value="duplicate">Duplicate</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuItem value="archive">Archive</DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      </DropdownMenuContent>
    </DropdownMenu>
  ));
}

describe("DropdownMenu", () => {
  it("opens on press with menu ARIA and its parts", async () => {
    const user = userEvent.setup();
    renderMenu();
    flush();
    const trigger = screen.getByRole("button", { name: "Actions" });
    expect(trigger.className).toBe("ui-dropdown-menu__trigger");
    expect(trigger.getAttribute("aria-haspopup")).toBe("menu");
    await user.click(trigger);
    const menu = await screen.findByRole("menu", { hidden: true });
    expect(menu.className).toBe("ui-dropdown-menu__content");
    const content = within(menu);
    expect(content.getByText("Rename").className).toBe("ui-dropdown-menu__item");
    expect(content.getByText("File").className).toBe("ui-dropdown-menu__label");
    expect(content.getByRole("menuitem", { name: "Rename", hidden: true })).toBeInTheDocument();
  });

  it("cycles arrow keys through the items and runs the selected action", async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    renderMenu(onAction);
    flush();
    await user.click(screen.getByRole("button", { name: "Actions" }));
    const menu = await screen.findByRole("menu", { hidden: true });
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    await waitFor(() =>
      expect(
        screen
          .getByRole("menuitem", { name: "Rename", hidden: true })
          .hasAttribute("data-highlighted"),
      ).toBe(true),
    );
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    await waitFor(() =>
      expect(
        screen
          .getByRole("menuitem", { name: "Duplicate", hidden: true })
          .hasAttribute("data-highlighted"),
      ).toBe(true),
    );
    fireEvent.keyDown(menu, { key: "Enter" });
    expect(onAction).toHaveBeenCalledWith("duplicate", expect.anything());
    await waitFor(() => expect(screen.queryByRole("menu", { hidden: true })).toBeNull());
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    renderMenu();
    flush();
    const trigger = screen.getByRole("button", { name: "Actions" });
    await user.click(trigger);
    await screen.findByRole("menu", { hidden: true });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu", { hidden: true })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("opens a submenu and shows its item", async () => {
    const user = userEvent.setup();
    renderMenu();
    flush();
    await user.click(screen.getByRole("button", { name: "Actions" }));
    await screen.findByRole("menu", { hidden: true });
    await user.click(screen.getByText("More"));
    await waitFor(() => expect(screen.queryByText("Archive")).not.toBeNull());
    expect(screen.getByText("Archive").className).toBe("ui-dropdown-menu__item");
  });

  it("toggles a checkbox item and reports the change", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(() => (
      <DropdownMenu onCheckedChange={onCheckedChange}>
        <DropdownMenuTrigger>View</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuCheckboxItem value="ruler" defaultChecked>
            Show ruler
          </DropdownMenuCheckboxItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ));
    flush();
    await user.click(screen.getByRole("button", { name: "View" }));
    const item = await screen.findByRole("menuitemcheckbox", { name: "Show ruler", hidden: true });
    expect(item.hasAttribute("data-checked")).toBe(true);
    await user.click(item);
    expect(onCheckedChange).toHaveBeenCalledWith(false, expect.anything());
    await waitFor(() =>
      expect(
        screen
          .getByRole("menuitemcheckbox", { name: "Show ruler", hidden: true })
          .hasAttribute("data-checked"),
      ).toBe(false),
    );
  });

  it("chooses a radio item in its group", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => (
      <DropdownMenu onValueChange={onValueChange}>
        <DropdownMenuTrigger>Layout</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuRadioGroup defaultValue="grid">
            <DropdownMenuRadioItem value="grid">Grid</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="list">List</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    ));
    flush();
    await user.click(screen.getByRole("button", { name: "Layout" }));
    expect(
      screen
        .getByRole("menuitemradio", { name: "Grid", hidden: true })
        .hasAttribute("data-checked"),
    ).toBe(true);
    await user.click(screen.getByRole("menuitemradio", { name: "List", hidden: true }));
    expect(onValueChange).toHaveBeenCalledWith("list", expect.anything());
    await waitFor(() =>
      expect(screen.queryByRole("menu", { hidden: true })).not.toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: "Layout" }));
    await waitFor(() =>
      expect(
        screen
          .getByRole("menuitemradio", { name: "List", hidden: true })
          .hasAttribute("data-checked"),
      ).toBe(true),
    );
  });

  it("drops ui- classes and data attributes when an item is unstyled", async () => {
    const user = userEvent.setup();
    render(() => (
      <DropdownMenu>
        <DropdownMenuTrigger>Plain</DropdownMenuTrigger>
        <DropdownMenuContent unstyled class="own">
          <DropdownMenuItem unstyled>Nothing added</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ));
    flush();
    await user.click(screen.getByRole("button", { name: "Plain" }));
    const menu = await screen.findByRole("menu", { hidden: true });
    expect(menu.className).toBe("own");
    const item = screen.getByRole("menuitem", { name: "Nothing added", hidden: true });
    expect(item.className).toBe("");
    expect(item.hasAttribute("data-variant")).toBe(false);
  });

  it("opens when a signal toggles open after render", async () => {
    const [open, setOpen] = createSignal(false);
    render(() => (
      <DropdownMenu open={open()}>
        <DropdownMenuContent>
          <DropdownMenuItem value="signal">Controlled</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ));
    flush();
    expect(screen.queryByRole("menu", { hidden: true })).toBeNull();
    setOpen(true);
    flush();
    await waitFor(() => expect(screen.getByRole("menu", { hidden: true })).toBeInTheDocument());
    setOpen(false);
    flush();
    await waitFor(() => expect(screen.queryByRole("menu", { hidden: true })).toBeNull());
  });
});
