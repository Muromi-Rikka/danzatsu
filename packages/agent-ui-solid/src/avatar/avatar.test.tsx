import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarImage } from "./avatar";

describe("Avatar", () => {
  it("renders the default size and its fallback", () => {
    const { container } = render(() => (
      <Avatar>
        <AvatarFallback>CN</AvatarFallback>
      </Avatar>
    ));
    flush();
    const avatar = container.querySelector<HTMLElement>(":scope > *")!;
    expect(avatar.className).toBe("ui-avatar");
    expect(avatar.getAttribute("data-size")).toBe("default");
    expect(screen.getByText("CN").className).toBe("ui-avatar__fallback");
  });

  it("renders the small and large sizes", () => {
    const { container } = render(() => (
      <>
        <Avatar size="sm" />
        <Avatar size="lg" />
      </>
    ));
    flush();
    const avatars = container.querySelectorAll(".ui-avatar");
    expect(avatars[0]?.getAttribute("data-size")).toBe("sm");
    expect(avatars[1]?.getAttribute("data-size")).toBe("lg");
  });

  it("renders the image, badge and group markup", () => {
    const { container } = render(() => (
      <AvatarGroup>
        <Avatar>
          <AvatarImage src="/ada.png" alt="Ada" />
          <AvatarFallback>AD</AvatarFallback>
          <AvatarBadge />
        </Avatar>
      </AvatarGroup>
    ));
    flush();
    const image = container.querySelector(".ui-avatar__image");
    expect(image?.getAttribute("alt")).toBe("Ada");
    expect(container.querySelector(".ui-avatar__group")?.className).toBe("ui-avatar__group");
    expect(container.querySelector(".ui-avatar__badge")).not.toBeNull();
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(() => (
      <Avatar unstyled class="own">
        <AvatarBadge unstyled class="own-badge" />
      </Avatar>
    ));
    flush();
    const avatar = container.querySelector<HTMLElement>(":scope > *")!;
    expect(avatar.className).toBe("own");
    expect(avatar.hasAttribute("data-size")).toBe(false);
    expect(document.querySelector(".own-badge")?.className).toBe("own-badge");
  });

  it("keeps the caller's class next to the avatar class", () => {
    const { container } = render(() => <Avatar class="own" />);
    flush();
    const avatar = container.querySelector<HTMLElement>(":scope > *")!;
    expect(avatar.className).toBe("ui-avatar own");
  });

  it("reacts when the size changes after render", () => {
    const [size, setSize] = createSignal<"default" | "lg">("default");
    const { container } = render(() => (
      <Avatar size={size()}>
        <AvatarFallback>CN</AvatarFallback>
      </Avatar>
    ));
    flush();
    const avatar = container.querySelector<HTMLElement>(":scope > *")!;
    expect(avatar.getAttribute("data-size")).toBe("default");
    setSize("lg");
    flush();
    expect(avatar.getAttribute("data-size")).toBe("lg");
  });
});
