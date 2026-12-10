import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render } from "@solidjs/testing-library";
import { AspectRatio } from "./aspect-ratio";

describe("AspectRatio", () => {
  it("renders the default 16 / 9 ratio inline", () => {
    const { container } = render(() => <AspectRatio />);
    flush();
    const box = container.querySelector<HTMLElement>(":scope > *")!;
    expect(box.className).toBe("ui-aspect-ratio");
    expect(parseFloat(box.style.getPropertyValue("aspect-ratio"))).toBeCloseTo(16 / 9);
  });

  it("uses the ratio prop", () => {
    const { container } = render(() => <AspectRatio ratio={4 / 3} />);
    flush();
    const box = container.querySelector<HTMLElement>(":scope > *")!;
    expect(parseFloat(box.style.getPropertyValue("aspect-ratio"))).toBeCloseTo(4 / 3);
  });

  it("drops every ui- class when unstyled and keeps the ratio", () => {
    const { container } = render(() => <AspectRatio unstyled class="own" ratio={1} />);
    flush();
    const box = container.querySelector<HTMLElement>(":scope > *")!;
    expect(box.className).toBe("own");
    expect(parseFloat(box.style.getPropertyValue("aspect-ratio"))).toBe(1);
  });

  it("reacts when the ratio changes after render", () => {
    const [ratio, setRatio] = createSignal(1);
    const { container } = render(() => <AspectRatio ratio={ratio()} />);
    flush();
    const box = container.querySelector<HTMLElement>(":scope > *")!;
    expect(parseFloat(box.style.getPropertyValue("aspect-ratio"))).toBe(1);
    setRatio(2);
    flush();
    expect(parseFloat(box.style.getPropertyValue("aspect-ratio"))).toBe(2);
  });
});
