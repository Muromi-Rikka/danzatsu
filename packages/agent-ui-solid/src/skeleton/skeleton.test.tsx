import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import { Skeleton } from "./skeleton";

describe("Skeleton", () => {
  it("renders a pulsing block hidden from assistive technology", () => {
    const { container } = render(() => <Skeleton />);
    flush();
    const skeleton = container.querySelector<HTMLElement>(":scope > *")!;
    expect(skeleton.className).toBe("ui-skeleton");
    expect(skeleton.getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps content visible when it has children", () => {
    render(() => <Skeleton>Loading</Skeleton>);
    flush();
    const skeleton = screen.getByText("Loading");
    expect(skeleton.hasAttribute("aria-hidden")).toBe(false);
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(() => <Skeleton unstyled class="own" />);
    flush();
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("own");
  });

  it("reacts when the class prop changes after render", () => {
    const [extra, setExtra] = createSignal("first");
    const { container } = render(() => <Skeleton class={extra()} />);
    flush();
    const skeleton = container.querySelector<HTMLElement>(":scope > *")!;
    expect(skeleton.className).toBe("ui-skeleton first");
    setExtra("second");
    flush();
    expect(skeleton.className).toBe("ui-skeleton second");
  });
});
