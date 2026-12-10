import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from "./menubar";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

function renderMenubar(onAction = vi.fn()) {
  return render(() => (
    <Menubar>
      <MenubarMenu onAction={onAction}>
        <MenubarTrigger>File</MenubarTrigger>
        <MenubarContent>
          <MenubarItem value="new">
            New <MenubarShortcut>⌘N</MenubarShortcut>
          </MenubarItem>
          <MenubarSeparator />
          <MenubarCheckboxItem value="word">Word count</MenubarCheckboxItem>
        </MenubarContent>
      </MenubarMenu>
      <MenubarMenu>
        <MenubarTrigger>Edit</MenubarTrigger>
        <MenubarContent>
          <MenubarItem value="undo">Undo</MenubarItem>
          <MenubarItem value="redo">Redo</MenubarItem>
        </MenubarContent>
      </MenubarMenu>
    </Menubar>
  ));
}

describe("Menubar", () => {
  it("opens the first menu on press and renders its parts", async () => {
    const user = userEvent.setup();
    renderMenubar();
    flush();
    const bar = screen.getByRole("menubar", { hidden: true });
    expect(bar.className).toBe("ui-menubar");
    const file = screen.getByRole("menuitem", { name: "File", hidden: true });
    expect(file.className).toBe("ui-menubar__trigger");
    expect(file.getAttribute("aria-haspopup")).toBe("menu");
    await user.click(file);
    const menu = await screen.findByRole("menu", { hidden: true });
    expect(menu.className).toBe("ui-menubar__content");
    expect(screen.getByRole("menuitem", { name: /New/, hidden: true })).toBeInTheDocument();
  });

  it("moves to the next trigger with the arrow key and opens its menu", async () => {
    const user = userEvent.setup();
    renderMenubar();
    flush();
    await user.tab();
    const file = screen.getByRole("menuitem", { name: "File", hidden: true });
    expect(document.activeElement).toBe(file);
    await user.keyboard("{ArrowRight}");
    await waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("menuitem", { name: "Edit", hidden: true }),
      ),
    );
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    const menu = await screen.findByRole("menu", { hidden: true });
    expect(menu.hasAttribute("data-open")).toBe(true);
    expect(screen.getByRole("menuitem", { name: "Undo", hidden: true })).toBeInTheDocument();
  });

  it("switches open menus when another trigger is pressed", async () => {
    const user = userEvent.setup();
    renderMenubar();
    flush();
    await user.click(screen.getByRole("menuitem", { name: "File", hidden: true }));
    await screen.findByRole("menu", { hidden: true });
    await user.click(screen.getByRole("menuitem", { name: "Edit", hidden: true }));
    await waitFor(() => {
      const menus = screen.getAllByRole("menu", { hidden: true });
      expect(menus).toHaveLength(1);
      expect(menus[0]?.hasAttribute("data-open")).toBe(true);
    });
    expect(screen.getByRole("menuitem", { name: "Undo", hidden: true })).toBeInTheDocument();
  });

  it("toggles a checkbox item and reports the change", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(() => (
      <Menubar>
        <MenubarMenu onCheckedChange={onCheckedChange}>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent>
            <MenubarCheckboxItem value="ruler" defaultChecked>
              Show ruler
            </MenubarCheckboxItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
    ));
    flush();
    await user.click(screen.getByRole("menuitem", { name: "View", hidden: true }));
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

  it("opens a menu when a signal toggles its open state", async () => {
    const [open, setOpen] = createSignal(false);
    render(() => (
      <Menubar>
        <MenubarMenu open={open()}>
          <MenubarTrigger>View</MenubarTrigger>
          <MenubarContent>
            <MenubarItem value="undo">Undo</MenubarItem>
          </MenubarContent>
        </MenubarMenu>
      </Menubar>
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
