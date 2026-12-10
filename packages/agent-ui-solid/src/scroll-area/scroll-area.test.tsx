import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import { ScrollArea, ScrollBar } from "./scroll-area";

describe("ScrollArea", () => {
  it("renders the root, viewport, content and a default vertical scrollbar", () => {
    const { container } = render(() => (
      <ScrollArea>
        <p>Release notes</p>
      </ScrollArea>
    ));
    flush();
    expect(container.querySelector(".ui-scroll-area")).toBeTruthy();
    expect(container.querySelector(".ui-scroll-area__viewport")).toBeTruthy();
    expect(container.querySelector(".ui-scroll-area__content")?.textContent).toBe("Release notes");
    const scrollbar = container.querySelector(".ui-scroll-area__scrollbar");
    expect(scrollbar?.getAttribute("data-orientation")).toBe("vertical");
    expect(container.querySelector(".ui-scroll-area__thumb")).toBeTruthy();
    expect(screen.getByText("Release notes")).toBeTruthy();
  });

  it("renders a horizontal scrollbar when ScrollBar asks for one", () => {
    const { container } = render(() => (
      <ScrollArea>
        <p>Palette</p>
        <ScrollBar orientation="horizontal" />
      </ScrollArea>
    ));
    flush();
    const bars = container.querySelectorAll(".ui-scroll-area__scrollbar");
    expect(Array.from(bars).map((bar) => bar.getAttribute("data-orientation"))).toEqual(
      expect.arrayContaining(["vertical", "horizontal"]),
    );
  });

  it("keeps the caller's class beside the base class", () => {
    const { container } = render(() => (
      <ScrollArea class="own">
        <p>Tags</p>
      </ScrollArea>
    ));
    flush();
    const root = container.querySelector(".ui-scroll-area");
    expect(root?.className).toBe("ui-scroll-area own");
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(() => (
      <ScrollArea unstyled class="own">
        <p>Tags</p>
      </ScrollArea>
    ));
    flush();
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("own");
    expect(container.querySelector(".ui-scroll-area__viewport")).toBeNull();
    expect(container.querySelector(".ui-scroll-area__scrollbar")).toBeNull();
  });

  it("reacts when the class prop changes after render", () => {
    const [extra, setExtra] = createSignal("first");
    const { container } = render(() => (
      <ScrollArea class={extra()}>
        <p>Tags</p>
      </ScrollArea>
    ));
    flush();
    const root = container.querySelector(".ui-scroll-area");
    expect(root?.className).toBe("ui-scroll-area first");
    setExtra("second");
    flush();
    expect(root?.className).toBe("ui-scroll-area second");
  });
});
