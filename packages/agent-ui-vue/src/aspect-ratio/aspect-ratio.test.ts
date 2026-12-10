import { describe, expect, it } from "vitest";
import { render } from "../test-utils";
import { AspectRatio } from "./aspect-ratio";

describe("AspectRatio", () => {
  it("renders the default 16 / 9 ratio inline", () => {
    const mounted = render(AspectRatio);
    const container = mounted.container;
    const box = container.querySelector<HTMLElement>(":scope > *")!;
    expect(box.className).toBe("ui-aspect-ratio");
    expect(parseFloat(box.style.getPropertyValue("aspect-ratio"))).toBeCloseTo(16 / 9);
  });

  it("uses the ratio prop", () => {
    const mounted = render(AspectRatio, { props: { ratio: 4 / 3 } });
    const container = mounted.container;
    const box = container.querySelector<HTMLElement>(":scope > *")!;
    expect(parseFloat(box.style.getPropertyValue("aspect-ratio"))).toBeCloseTo(4 / 3);
  });

  it("drops every ui- class when unstyled and keeps the ratio", () => {
    const mounted = render(AspectRatio, {
      props: { unstyled: true, className: "own", ratio: 1 },
    });
    const container = mounted.container;
    const box = container.querySelector<HTMLElement>(":scope > *")!;
    expect(box.className).toBe("own");
    expect(parseFloat(box.style.getPropertyValue("aspect-ratio"))).toBe(1);
  });
});
