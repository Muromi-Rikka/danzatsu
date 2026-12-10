import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import { Skeleton } from "./skeleton";

describe("Skeleton", () => {
  it("renders a pulsing block hidden from assistive technology", () => {
    const mounted = render(Skeleton);
    const container = mounted.container;
    const skeleton = container.querySelector<HTMLElement>(":scope > *")!;
    expect(skeleton.className).toBe("ui-skeleton");
    expect(skeleton.getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps content visible when it has children", () => {
    render(Skeleton, { slots: { default: () => "Loading" } });
    const skeleton = screen.getByText("Loading");
    expect(skeleton.hasAttribute("aria-hidden")).toBe(false);
  });

  it("drops every ui- class when unstyled", () => {
    const mounted = render(Skeleton, { props: { unstyled: true, className: "own" } });
    const container = mounted.container;
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("own");
  });
});
