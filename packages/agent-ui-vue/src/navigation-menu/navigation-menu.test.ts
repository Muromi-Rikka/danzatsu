import { describe, expect, it } from "vitest";
import { h } from "vue";
import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from "./navigation-menu";

function Example(props: { value?: string | null } = {}) {
  return h(NavigationMenu, { "aria-label": "Main", value: props.value }, () => [
    h(NavigationMenuList, null, () => [
      h(NavigationMenuItem, { value: "guides" }, () => [
        h(NavigationMenuTrigger, null, () => "Guides"),
        h(NavigationMenuContent, null, () => [
          h(NavigationMenuLink, { href: "/docs" }, () => "Introduction"),
        ]),
      ]),
    ]),
    h(NavigationMenuViewport),
  ]);
}

describe("NavigationMenu", () => {
  it("renders the nav, list, item and trigger classes", () => {
    render(Example);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(nav.className).toBe("ui-navigation-menu");
    expect(nav.querySelector(".ui-navigation-menu__list")).not.toBeNull();
    const trigger = screen.getByRole("button", { name: "Guides" });
    expect(trigger.className).toBe("ui-navigation-menu__trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens the panel from the trigger", async () => {
    const user = userEvent.setup();
    render(Example);
    await user.click(screen.getByRole("button", { name: "Guides" }));
    expect(screen.getByRole("button", { name: "Guides" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(screen.getByRole("link", { name: "Introduction", hidden: true })).toBeInTheDocument();
  });

  it("drops ui- classes when unstyled", () => {
    render(NavigationMenu, {
      attrs: { "aria-label": "Main" },
      props: { unstyled: true, className: "own-nav" },
      slots: {
        default: () => [
          h(NavigationMenuList, { unstyled: true, className: "own-list" }, () => [
            h(NavigationMenuItem, { value: "home", unstyled: true, className: "own-item" }, () => [
              h(NavigationMenuTrigger, { unstyled: true, className: "own-trigger" }, () => "Home"),
            ]),
          ]),
        ],
      },
    });
    expect(screen.getByRole("navigation", { name: "Main" }).className).toBe("own-nav");
    expect(document.querySelector(".own-list")?.className).toBe("own-list");
    expect(screen.getByRole("button", { name: "Home" }).className).toBe("own-trigger");
  });

  it("closes the open panel when the controlled value becomes null", async () => {
    const view = render(Example, { props: { value: "guides" } });
    expect(screen.getByRole("button", { name: "Guides" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    await view.rerender({ value: null });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Guides" }).getAttribute("aria-expanded")).toBe(
        "false",
      ),
    );
  });
});
