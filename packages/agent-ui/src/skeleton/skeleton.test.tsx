import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Skeleton } from "./skeleton";

describe("Skeleton", () => {
  it("renders a pulsing block hidden from assistive technology", () => {
    const { container } = render(<Skeleton />);
    const skeleton = container.querySelector<HTMLElement>(":scope > *")!;
    expect(skeleton.className).toBe("ui-skeleton");
    expect(skeleton.getAttribute("aria-hidden")).toBe("true");
  });

  it("keeps content visible when it has children", () => {
    render(<Skeleton>Loading</Skeleton>);
    const skeleton = screen.getByText("Loading");
    expect(skeleton.hasAttribute("aria-hidden")).toBe(false);
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(<Skeleton unstyled className="own" />);
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("own");
  });
});
