import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import { defineComponent, h } from "vue";
import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup, AvatarImage } from "./avatar";

describe("Avatar", () => {
  it("renders the default size and its fallback", () => {
    const mounted = render(Avatar, {
      slots: { default: () => h(AvatarFallback, null, () => "CN") },
    });
    const container = mounted.container;
    const avatar = container.querySelector<HTMLElement>(":scope > *")!;
    expect(avatar.className).toBe("ui-avatar");
    expect(avatar.getAttribute("data-size")).toBe("default");
    expect(screen.getByText("CN").className).toBe("ui-avatar__fallback");
  });

  it("renders the small and large sizes", () => {
    const Sizes = defineComponent({
      setup: () => () => [h(Avatar, { size: "sm" }), h(Avatar, { size: "lg" })],
    });
    const mounted = render(Sizes);
    const container = mounted.container;
    const avatars = container.querySelectorAll(".ui-avatar");
    expect(avatars[0]?.getAttribute("data-size")).toBe("sm");
    expect(avatars[1]?.getAttribute("data-size")).toBe("lg");
  });

  it("renders the image, badge and group markup", () => {
    const mounted = render(AvatarGroup, {
      slots: {
        default: () =>
          h(Avatar, null, () => [
            h(AvatarImage, { src: "/ada.png", alt: "Ada" }),
            h(AvatarFallback, null, () => "AD"),
            h(AvatarBadge),
          ]),
      },
    });
    const container = mounted.container;
    const image = container.querySelector(".ui-avatar__image");
    expect(image?.getAttribute("alt")).toBe("Ada");
    expect(container.querySelector(".ui-avatar__group")?.className).toBe("ui-avatar__group");
    expect(container.querySelector(".ui-avatar__badge")).not.toBeNull();
  });

  it("drops every ui- class when unstyled", () => {
    const mounted = render(Avatar, {
      props: { unstyled: true, className: "own" },
      slots: { default: () => h(AvatarBadge, { unstyled: true, className: "own-badge" }) },
    });
    const container = mounted.container;
    const avatar = container.querySelector<HTMLElement>(":scope > *")!;
    expect(avatar.className).toBe("own");
    expect(avatar.hasAttribute("data-size")).toBe(false);
    expect(document.querySelector(".own-badge")?.className).toBe("own-badge");
  });

  it("keeps the caller's class next to the avatar class", () => {
    const mounted = render(Avatar, { props: { className: "own" } });
    const avatar = mounted.container.querySelector<HTMLElement>(":scope > *")!;
    expect(avatar.className).toBe("ui-avatar own");
  });
});
