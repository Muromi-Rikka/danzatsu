import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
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

function Example() {
  return (
    <NavigationMenu aria-label="Main">
      <NavigationMenuList>
        <NavigationMenuItem value="guides">
          <NavigationMenuTrigger>Guides</NavigationMenuTrigger>
          <NavigationMenuContent>
            <NavigationMenuLink href="/docs">Introduction</NavigationMenuLink>
          </NavigationMenuContent>
        </NavigationMenuItem>
      </NavigationMenuList>
      <NavigationMenuViewport />
    </NavigationMenu>
  );
}

describe("NavigationMenu", () => {
  it("renders the nav, list, item and trigger classes", () => {
    render(<Example />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(nav.className).toBe("ui-navigation-menu");
    expect(nav.querySelector(".ui-navigation-menu__list")).not.toBeNull();
    const trigger = screen.getByRole("button", { name: "Guides" });
    expect(trigger.className).toBe("ui-navigation-menu__trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens the panel from the trigger", async () => {
    const user = userEvent.setup();
    render(<Example />);
    await user.click(screen.getByRole("button", { name: "Guides" }));
    expect(screen.getByRole("button", { name: "Guides" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(screen.getByRole("link", { name: "Introduction", hidden: true })).toBeInTheDocument();
  });

  it("drops ui- classes when unstyled", () => {
    render(
      <NavigationMenu aria-label="Main" unstyled className="own-nav">
        <NavigationMenuList unstyled className="own-list">
          <NavigationMenuItem value="home" unstyled className="own-item">
            <NavigationMenuTrigger unstyled className="own-trigger">
              Home
            </NavigationMenuTrigger>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>,
    );
    expect(screen.getByRole("navigation", { name: "Main" }).className).toBe("own-nav");
    expect(document.querySelector(".own-list")?.className).toBe("own-list");
    expect(screen.getByRole("button", { name: "Home" }).className).toBe("own-trigger");
  });

  it("closes the open panel when the controlled value becomes null", () => {
    const { rerender } = render(
      <NavigationMenu aria-label="Main" value="guides">
        <NavigationMenuList>
          <NavigationMenuItem value="guides">
            <NavigationMenuTrigger>Guides</NavigationMenuTrigger>
            <NavigationMenuContent>
              <NavigationMenuLink href="/docs">Introduction</NavigationMenuLink>
            </NavigationMenuContent>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>,
    );
    expect(screen.getByRole("button", { name: "Guides" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    rerender(
      <NavigationMenu aria-label="Main" value={null}>
        <NavigationMenuList>
          <NavigationMenuItem value="guides">
            <NavigationMenuTrigger>Guides</NavigationMenuTrigger>
            <NavigationMenuContent>
              <NavigationMenuLink href="/docs">Introduction</NavigationMenuLink>
            </NavigationMenuContent>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>,
    );
    expect(screen.getByRole("button", { name: "Guides" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });
});
