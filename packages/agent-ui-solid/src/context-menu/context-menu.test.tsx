import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "./context-menu";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

function renderContextMenu(onAction = vi.fn()) {
  return render(() => (
    <ContextMenu onAction={onAction}>
      <ContextMenuTrigger>Right-click here</ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem value="copy">Copy</ContextMenuItem>
        <ContextMenuItem value="paste">Paste</ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuSub>
          <ContextMenuSubTrigger>Share</ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuItem value="email">Email</ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
      </ContextMenuContent>
    </ContextMenu>
  ));
}

describe("ContextMenu", () => {
  it("opens at the pointer on a right-click and keeps its parts", async () => {
    const user = userEvent.setup();
    renderContextMenu();
    flush();
    const area = screen.getByText("Right-click here");
    fireEvent.contextMenu(area, { clientX: 40, clientY: 40 });
    const menu = await screen.findByRole("menu", { hidden: true });
    expect(menu.className).toBe("ui-context-menu__content");
    expect(area.className).toBe("ui-context-menu__trigger");
    expect(screen.getByText("Copy").className).toBe("ui-context-menu__item");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu", { hidden: true })).toBeNull());
  });

  it("exposes menu state on the context area while open", async () => {
    renderContextMenu();
    flush();
    const area = screen.getByText("Right-click here");
    expect(area.hasAttribute("data-open")).toBe(false);
    fireEvent.contextMenu(area);
    const menu = await screen.findByRole("menu", { hidden: true });
    expect(menu.hasAttribute("data-open")).toBe(true);
    expect(area.hasAttribute("data-open")).toBe(true);
  });

  it("opens a submenu and shows its item", async () => {
    const user = userEvent.setup();
    renderContextMenu();
    flush();
    const area = screen.getByText("Right-click here");
    fireEvent.contextMenu(area);
    await screen.findByRole("menu", { hidden: true });
    await user.click(screen.getByText("Share"));
    await waitFor(() => expect(screen.queryByText("Email")).not.toBeNull());
    expect(screen.getByText("Email").className).toBe("ui-context-menu__item");
  });

  it("toggles a checkbox item through the menu behavior", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(() => (
      <ContextMenu onCheckedChange={onCheckedChange}>
        <ContextMenuTrigger>Area</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuCheckboxItem value="grid" defaultChecked>
            Show grid
          </ContextMenuCheckboxItem>
        </ContextMenuContent>
      </ContextMenu>
    ));
    flush();
    fireEvent.contextMenu(screen.getByText("Area"));
    const item = await screen.findByRole("menuitemcheckbox", { name: "Show grid", hidden: true });
    expect(item.getAttribute("data-checked")).toBeDefined();
    await user.click(item);
    expect(onCheckedChange).toHaveBeenCalledWith(false, expect.anything());
    await waitFor(() =>
      expect(
        screen
          .getByRole("menuitemcheckbox", { name: "Show grid", hidden: true })
          .hasAttribute("data-checked"),
      ).toBe(false),
    );
  });

  it("drops ui- classes when the item is unstyled", async () => {
    render(() => (
      <ContextMenu>
        <ContextMenuTrigger>Area</ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem unstyled>Plain</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
    ));
    flush();
    fireEvent.contextMenu(screen.getByText("Area"));
    const item = await screen.findByRole("menuitem", { name: "Plain", hidden: true });
    expect(item.className).toBe("");
    expect(item.hasAttribute("data-variant")).toBe(false);
  });

  it("opens when a signal toggles open after render", async () => {
    const [open, setOpen] = createSignal(false);
    render(() => (
      <ContextMenu open={open()}>
        <ContextMenuContent>
          <ContextMenuItem value="signal">Controlled</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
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
