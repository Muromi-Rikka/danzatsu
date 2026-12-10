import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { ScrollArea, ScrollBar } from "./scroll-area";

describe("ScrollArea", () => {
  it("renders the root, viewport, content and a default vertical scrollbar", () => {
    const { container } = render(
      <ScrollArea>
        <p>Release notes</p>
      </ScrollArea>,
    );
    const root = container.querySelector(".ui-scroll-area");
    expect(root).toBeTruthy();
    const viewport = container.querySelector(".ui-scroll-area__viewport");
    expect(viewport).toBeTruthy();
    expect(container.querySelector(".ui-scroll-area__content")?.textContent).toBe("Release notes");
    const scrollbar = container.querySelector(".ui-scroll-area__scrollbar");
    expect(scrollbar?.getAttribute("data-orientation")).toBe("vertical");
    expect(container.querySelector(".ui-scroll-area__thumb")).toBeTruthy();
    expect(screen.getByText("Release notes")).toBeTruthy();
  });

  it("renders a horizontal scrollbar when ScrollBar asks for one", () => {
    const { container } = render(
      <ScrollArea>
        <p>Palette</p>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>,
    );
    const bars = container.querySelectorAll(".ui-scroll-area__scrollbar");
    expect(Array.from(bars).map((bar) => bar.getAttribute("data-orientation"))).toEqual(
      expect.arrayContaining(["vertical", "horizontal"]),
    );
  });

  it("keeps the caller's class beside the base class", () => {
    const { container } = render(
      <ScrollArea className="own">
        <p>Tags</p>
      </ScrollArea>,
    );
    const root = container.querySelector(".ui-scroll-area");
    expect(root?.className).toBe("ui-scroll-area own");
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(
      <ScrollArea unstyled className="own">
        <p>Tags</p>
      </ScrollArea>,
    );
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("own");
    expect(container.querySelector(".ui-scroll-area__viewport")).toBeNull();
    expect(container.querySelector(".ui-scroll-area__scrollbar")).toBeNull();
  });
});
