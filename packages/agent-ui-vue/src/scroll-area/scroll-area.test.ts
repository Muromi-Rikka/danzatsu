import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import { h } from "vue";
import { ScrollArea, ScrollBar } from "./scroll-area";

describe("ScrollArea", () => {
  it("renders the root, viewport, content and a default vertical scrollbar", () => {
    const mounted = render(ScrollArea, {
      slots: { default: () => h("p", null, "Release notes") },
    });
    const container = mounted.container;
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
    const mounted = render(ScrollArea, {
      slots: {
        default: () => [h("p", null, "Palette"), h(ScrollBar, { orientation: "horizontal" })],
      },
    });
    const container = mounted.container;
    const bars = container.querySelectorAll(".ui-scroll-area__scrollbar");
    expect(Array.from(bars).map((bar) => bar.getAttribute("data-orientation"))).toEqual(
      expect.arrayContaining(["vertical", "horizontal"]),
    );
  });

  it("keeps the caller's class beside the base class", () => {
    const mounted = render(ScrollArea, {
      props: { className: "own" },
      slots: { default: () => h("p", null, "Tags") },
    });
    const container = mounted.container;
    const root = container.querySelector(".ui-scroll-area");
    expect(root?.className).toBe("ui-scroll-area own");
  });

  it("drops every ui- class when unstyled", () => {
    const mounted = render(ScrollArea, {
      props: { unstyled: true, className: "own" },
      slots: { default: () => h("p", null, "Tags") },
    });
    const container = mounted.container;
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("own");
    expect(container.querySelector(".ui-scroll-area__viewport")).toBeNull();
    expect(container.querySelector(".ui-scroll-area__scrollbar")).toBeNull();
  });
});
