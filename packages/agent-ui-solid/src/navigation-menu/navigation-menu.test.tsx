import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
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

function Example(props: { value?: string }) {
  return (
    <NavigationMenu aria-label="Main" value={props.value}>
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
    render(() => <Example />);
    flush();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(nav.className).toBe("ui-navigation-menu");
    expect(nav.querySelector(".ui-navigation-menu__list")).not.toBeNull();
    const trigger = screen.getByRole("button", { name: "Guides" });
    expect(trigger.className).toBe("ui-navigation-menu__trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens the panel from the trigger", async () => {
    const user = userEvent.setup();
    render(() => <Example />);
    flush();
    await user.click(screen.getByRole("button", { name: "Guides" }));
    expect(screen.getByRole("button", { name: "Guides" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    expect(screen.getByRole("link", { name: "Introduction", hidden: true })).toBeInTheDocument();
  });

  it("drops ui- classes when unstyled", () => {
    render(() => (
      <NavigationMenu aria-label="Main" unstyled class="own-nav">
        <NavigationMenuList unstyled class="own-list">
          <NavigationMenuItem value="home" unstyled class="own-item">
            <NavigationMenuTrigger unstyled class="own-trigger">
              Home
            </NavigationMenuTrigger>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>
    ));
    flush();
    expect(screen.getByRole("navigation", { name: "Main" }).className).toBe("own-nav");
    expect(document.querySelector(".own-list")?.className).toBe("own-list");
    expect(screen.getByRole("button", { name: "Home" }).className).toBe("own-trigger");
  });

  it("closes the open panel when the controlled value becomes null", () => {
    const [value, setValue] = createSignal<string | null>("guides");
    render(() => (
      <NavigationMenu aria-label="Main" value={value()} onValueChange={(next) => setValue(next)}>
        <NavigationMenuList>
          <NavigationMenuItem value="guides">
            <NavigationMenuTrigger>Guides</NavigationMenuTrigger>
            <NavigationMenuContent>
              <NavigationMenuLink href="/docs">Introduction</NavigationMenuLink>
            </NavigationMenuContent>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>
    ));
    flush();
    expect(screen.getByRole("button", { name: "Guides" }).getAttribute("aria-expanded")).toBe(
      "true",
    );
    setValue(null);
    flush();
    expect(screen.getByRole("button", { name: "Guides" }).getAttribute("aria-expanded")).toBe(
      "false",
    );
  });
});
