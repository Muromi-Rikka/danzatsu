import { describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { fireEvent, screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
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
  return render(ContextMenu, {
    props: { onAction },
    slots: {
      default: () => [
        h(ContextMenuTrigger, null, () => "Right-click here"),
        h(ContextMenuContent, null, () => [
          h(ContextMenuItem, { value: "copy" }, () => "Copy"),
          h(ContextMenuItem, { value: "paste" }, () => "Paste"),
          h(ContextMenuSeparator),
          h(ContextMenuSub, null, () => [
            h(ContextMenuSubTrigger, null, () => "Share"),
            h(ContextMenuSubContent, null, () => [
              h(ContextMenuItem, { value: "email" }, () => "Email"),
            ]),
          ]),
        ]),
      ],
    },
  });
}

describe("ContextMenu", () => {
  it("opens at the pointer on a right-click and keeps its parts", async () => {
    const user = userEvent.setup();
    renderContextMenu();
    const area = screen.getByText("Right-click here");
    await fireEvent.contextMenu(area, { clientX: 40, clientY: 40 });
    const menu = await screen.findByRole("menu", { hidden: true });
    expect(menu.className).toBe("ui-context-menu__content");
    expect(area.className).toBe("ui-context-menu__trigger");
    expect(screen.getByText("Copy").className).toBe("ui-context-menu__item");
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("menu", { hidden: true })).toBeNull());
  });

  it("exposes menu state on the context area while open", async () => {
    renderContextMenu();
    const area = screen.getByText("Right-click here");
    expect(area.hasAttribute("data-open")).toBe(false);
    await fireEvent.contextMenu(area);
    const menu = await screen.findByRole("menu", { hidden: true });
    expect(menu.hasAttribute("data-open")).toBe(true);
    expect(area.hasAttribute("data-open")).toBe(true);
  });

  it("opens a submenu and shows its item", async () => {
    const user = userEvent.setup();
    renderContextMenu();
    const area = screen.getByText("Right-click here");
    await fireEvent.contextMenu(area);
    await screen.findByRole("menu", { hidden: true });
    await user.click(screen.getByText("Share"));
    await waitFor(() => expect(screen.queryByText("Email")).not.toBeNull());
    expect(screen.getByText("Email").className).toBe("ui-context-menu__item");
  });

  it("toggles a checkbox item through the menu behavior", async () => {
    const user = userEvent.setup();
    const onCheckedChange = vi.fn();
    render(ContextMenu, {
      props: { onCheckedChange },
      slots: {
        default: () => [
          h(ContextMenuTrigger, null, () => "Area"),
          h(ContextMenuContent, null, () => [
            h(ContextMenuCheckboxItem, { value: "grid", defaultChecked: true }, () => "Show grid"),
          ]),
        ],
      },
    });
    await fireEvent.contextMenu(screen.getByText("Area"));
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
    render(ContextMenu, {
      slots: {
        default: () => [
          h(ContextMenuTrigger, null, () => "Area"),
          h(ContextMenuContent, null, () => [
            h(ContextMenuItem, { unstyled: true }, () => "Plain"),
          ]),
        ],
      },
    });
    await fireEvent.contextMenu(screen.getByText("Area"));
    const item = await screen.findByRole("menuitem", { name: "Plain", hidden: true });
    expect(item.className).toBe("");
    expect(item.hasAttribute("data-variant")).toBe(false);
  });
});
