import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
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
    const { container } = render(() => (
      <Card>
        <CardHeader>
          <CardTitle>Title</CardTitle>
          <CardDescription>Description</CardDescription>
          <CardAction>Action</CardAction>
        </CardHeader>
        <CardContent>Content</CardContent>
        <CardFooter>Footer</CardFooter>
      </Card>
    ));
    flush();
    expect(screen.getByText("Title").className).toBe("ui-card__title");
    expect(screen.getByText("Description").className).toBe("ui-card__description");
    expect(screen.getByText("Action").className).toBe("ui-card__action");
    expect(screen.getByText("Content").className).toBe("ui-card__content");
    expect(screen.getByText("Footer").className).toBe("ui-card__footer");
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("ui-card");
    expect(container.querySelector(".ui-card__header")).not.toBeNull();
  });

  it("renders the compact size as a data attribute", () => {
    const { container } = render(() => <Card size="sm" />);
    flush();
    const card = container.querySelector<HTMLElement>(":scope > *")!;
    expect(card.getAttribute("data-size")).toBe("sm");
    expect(card.className).toBe("ui-card");
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(() => (
      <Card unstyled class="own">
        <CardHeader unstyled class="own-header" />
      </Card>
    ));
    flush();
    const card = container.querySelector<HTMLElement>(":scope > *")!;
    expect(card.className).toBe("own");
    expect(card.hasAttribute("data-size")).toBe(false);
    expect(container.querySelector(".own-header")).not.toBeNull();
    expect(container.querySelector(".ui-card__header")).toBeNull();
  });

  it("reacts when the size changes after render", () => {
    const [size, setSize] = createSignal<"default" | "sm">("default");
    const { container } = render(() => <Card size={size()} />);
    flush();
    const card = container.querySelector<HTMLElement>(":scope > *")!;
    expect(card.getAttribute("data-size")).toBe("default");
    setSize("sm");
    flush();
    expect(card.getAttribute("data-size")).toBe("sm");
  });
});
