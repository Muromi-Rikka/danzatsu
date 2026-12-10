import { describe, expect, it } from "vitest";
import { h } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./card";

describe("Card", () => {
  it("renders every part with its class", () => {
    const mounted = render(Card, {
      slots: {
        default: () =>
          h("div", [
            h(CardHeader, null, {
              default: () => [
                h(CardTitle, null, { default: () => "Title" }),
                h(CardDescription, null, { default: () => "Description" }),
                h(CardAction, null, { default: () => "Action" }),
              ],
            }),
            h(CardContent, null, { default: () => "Content" }),
            h(CardFooter, null, { default: () => "Footer" }),
          ]),
      },
    });
    const container = mounted.container;
    expect(screen.getByText("Title").className).toBe("ui-card__title");
    expect(screen.getByText("Description").className).toBe("ui-card__description");
    expect(screen.getByText("Action").className).toBe("ui-card__action");
    expect(screen.getByText("Content").className).toBe("ui-card__content");
    expect(screen.getByText("Footer").className).toBe("ui-card__footer");
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("ui-card");
    expect(container.querySelector(".ui-card__header")).not.toBeNull();
  });

  it("renders the compact size as a data attribute", () => {
    const mounted = render(Card, { props: { size: "sm" } });
    const container = mounted.container;
    const card = container.querySelector<HTMLElement>(":scope > *")!;
    expect(card.getAttribute("data-size")).toBe("sm");
    expect(card.className).toBe("ui-card");
  });

  it("reacts when the size changes after render", async () => {
    const view = render(Card, { props: { size: "default" } });
    const card = view.container.querySelector<HTMLElement>(":scope > *")!;
    expect(card.getAttribute("data-size")).toBe("default");
    await view.rerender({ size: "sm" });
    expect(card.getAttribute("data-size")).toBe("sm");
  });

  it("drops every ui- class when unstyled", () => {
    const mounted = render(Card, {
      props: { unstyled: true, className: "own" },
      slots: {
        default: () => h(CardHeader, { unstyled: true, className: "own-header" }),
      },
    });
    const container = mounted.container;
    const card = container.querySelector<HTMLElement>(":scope > *")!;
    expect(card.className).toBe("own");
    expect(card.hasAttribute("data-size")).toBe(false);
    expect(container.querySelector(".own-header")).not.toBeNull();
    expect(container.querySelector(".ui-card__header")).toBeNull();
  });
});
