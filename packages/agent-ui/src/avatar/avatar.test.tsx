import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarImage } from "./avatar";

describe("Avatar", () => {
  it("renders the default size and its fallback", () => {
    const { container } = render(
      <Avatar>
        <AvatarFallback>CN</AvatarFallback>
      </Avatar>,
    );
    const avatar = container.querySelector<HTMLElement>(":scope > *")!;
    expect(avatar.className).toBe("ui-avatar");
    expect(avatar.getAttribute("data-size")).toBe("default");
    expect(screen.getByText("CN").className).toBe("ui-avatar__fallback");
  });

  it("renders the small and large sizes", () => {
    const { container } = render(
      <>
        <Avatar size="sm" />
        <Avatar size="lg" />
      </>,
    );
    const avatars = container.querySelectorAll(".ui-avatar");
    expect(avatars[0]?.getAttribute("data-size")).toBe("sm");
    expect(avatars[1]?.getAttribute("data-size")).toBe("lg");
  });

  it("renders the image, badge and group markup", () => {
    const { container } = render(
      <AvatarGroup>
        <Avatar>
          <AvatarImage src="/ada.png" alt="Ada" />
          <AvatarFallback>AD</AvatarFallback>
          <AvatarBadge />
        </Avatar>
      </AvatarGroup>,
    );
    const image = container.querySelector(".ui-avatar__image");
    expect(image?.getAttribute("alt")).toBe("Ada");
    expect(container.querySelector(".ui-avatar__group")?.className).toBe("ui-avatar__group");
    expect(container.querySelector(".ui-avatar__badge")).not.toBeNull();
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(
      <Avatar unstyled className="own">
        <AvatarBadge unstyled className="own-badge" />
      </Avatar>,
    );
    const avatar = container.querySelector<HTMLElement>(":scope > *")!;
    expect(avatar.className).toBe("own");
    expect(avatar.hasAttribute("data-size")).toBe(false);
    expect(document.querySelector(".own-badge")?.className).toBe("own-badge");
  });

  it("keeps the caller's class next to the avatar class", () => {
    const { container } = render(<Avatar className="own" />);
    const avatar = container.querySelector<HTMLElement>(":scope > *")!;
    expect(avatar.className).toBe("ui-avatar own");
  });
});
