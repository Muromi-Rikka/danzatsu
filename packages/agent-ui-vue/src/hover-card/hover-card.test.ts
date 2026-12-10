import { describe, expect, it } from "vitest";
import { defineComponent, h, ref } from "vue";
import { fireEvent, screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "./hover-card";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

function renderCard(unstyled = false) {
  return render(
    h(HoverCard, null, {
      default: () => [
        h(HoverCardTrigger, { href: "/team" }, { default: () => "Team" }),
        h(
          HoverCardContent,
          { unstyled, className: "own" },
          {
            default: () => h("p", null, "Join the team page"),
          },
        ),
      ],
    }),
  );
}

function cardOf(text: string) {
  return screen.getByText(text).closest<HTMLElement>(".ui-hover-card__content")!;
}

describe("HoverCard", () => {
  it("opens on hover and keeps the link as its trigger", async () => {
    const user = userEvent.setup();
    renderCard();
    const link = screen.getByRole("link", { name: "Team" });
    expect(link.className).toBe("ui-hover-card__trigger");
    expect(link.getAttribute("href")).toBe("/team");
    await user.hover(link);
    await waitFor(() => expect(screen.queryByText("Join the team page")).not.toBeNull());
    const card = cardOf("Join the team page");
    expect(card.className).toBe("ui-hover-card__content own");
    expect(card.hasAttribute("data-open")).toBe(true);
  });

  it("renders a custom trigger through asChild", () => {
    render(
      h(HoverCard, null, {
        default: () => [
          h(
            HoverCardTrigger,
            { asChild: true },
            {
              render: ({ props }: { props: Record<string, unknown> }) =>
                h("button", { ...props, type: "button" }, "Account"),
            },
          ),
          h(HoverCardContent, null, { default: () => "Preview" }),
        ],
      }),
    );
    expect(screen.getByRole("button", { name: "Account" }).className).toBe(
      "ui-hover-card__trigger",
    );
  });

  it("keeps the card closed until hover and forwards link attributes", () => {
    render(
      h(HoverCard, null, {
        default: () => [
          h(HoverCardTrigger, { href: "/account" }, { default: () => "Account" }),
          h(HoverCardContent, null, { default: () => "Preview" }),
        ],
      }),
    );
    expect(screen.getByRole("link", { name: "Account" }).getAttribute("href")).toBe("/account");
    expect(screen.queryByText("Preview")).toBeNull();
  });

  it("opens and closes when the open prop toggles", async () => {
    const open = ref(false);
    render(
      defineComponent({
        setup: () => () =>
          h(
            HoverCard,
            { open: open.value, delay: 0, closeDelay: 0 },
            {
              default: () => [
                h(HoverCardTrigger, { href: "/account" }, { default: () => "Account" }),
                h(HoverCardContent, null, { default: () => "Controlled preview" }),
              ],
            },
          ),
      }),
    );
    expect(screen.queryByText("Controlled preview")).toBeNull();
    open.value = true;
    await waitFor(() => expect(screen.queryByText("Controlled preview")).not.toBeNull());
    open.value = false;
    await waitFor(() => expect(screen.queryByText("Controlled preview")).toBeNull());
  });

  it("closes when the pointer leaves", async () => {
    const user = userEvent.setup();
    renderCard();
    const link = screen.getByRole("link", { name: "Team" });
    await user.hover(link);
    await waitFor(() => expect(screen.queryByText("Join the team page")).not.toBeNull());
    const card = cardOf("Join the team page");
    await fireEvent.pointerLeave(link, { clientX: 1000, clientY: 1000, pointerType: "mouse" });
    await waitFor(() => expect(card.hasAttribute("data-open")).toBe(false));
  });

  it("drops ui- classes when the content is unstyled", async () => {
    const user = userEvent.setup();
    renderCard(true);
    await user.hover(screen.getByRole("link", { name: "Team" }));
    await waitFor(() => expect(screen.queryByText("Join the team page")).not.toBeNull());
    expect(screen.getByText("Join the team page").parentElement?.className).toBe("own");
  });
});
