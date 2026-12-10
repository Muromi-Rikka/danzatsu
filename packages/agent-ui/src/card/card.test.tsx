import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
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
    const { container } = render(
      <Card>
        <CardHeader>
          <CardTitle>Title</CardTitle>
          <CardDescription>Description</CardDescription>
          <CardAction>Action</CardAction>
        </CardHeader>
        <CardContent>Content</CardContent>
        <CardFooter>Footer</CardFooter>
      </Card>,
    );
    expect(screen.getByText("Title").className).toBe("ui-card__title");
    expect(screen.getByText("Description").className).toBe("ui-card__description");
    expect(screen.getByText("Action").className).toBe("ui-card__action");
    expect(screen.getByText("Content").className).toBe("ui-card__content");
    expect(screen.getByText("Footer").className).toBe("ui-card__footer");
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("ui-card");
    expect(container.querySelector(".ui-card__header")).not.toBeNull();
  });

  it("renders the compact size as a data attribute", () => {
    const { container } = render(<Card size="sm" />);
    const card = container.querySelector<HTMLElement>(":scope > *")!;
    expect(card.getAttribute("data-size")).toBe("sm");
    expect(card.className).toBe("ui-card");
  });

  it("reacts when the size changes after render", () => {
    const { container, rerender } = render(<Card size="default" />);
    const card = container.querySelector<HTMLElement>(":scope > *")!;
    expect(card.getAttribute("data-size")).toBe("default");
    rerender(<Card size="sm" />);
    expect(card.getAttribute("data-size")).toBe("sm");
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(
      <Card unstyled className="own">
        <CardHeader unstyled className="own-header" />
      </Card>,
    );
    const card = container.querySelector<HTMLElement>(":scope > *")!;
    expect(card.className).toBe("own");
    expect(card.hasAttribute("data-size")).toBe(false);
    expect(container.querySelector(".own-header")).not.toBeNull();
    expect(container.querySelector(".ui-card__header")).toBeNull();
  });
});
