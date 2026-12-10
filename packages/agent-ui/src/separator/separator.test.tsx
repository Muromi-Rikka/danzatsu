import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Separator } from "./separator";

describe("Separator", () => {
  it("renders a horizontal decorative line by default", () => {
    const { container } = render(<Separator />);
    const separator = container.querySelector<HTMLElement>(":scope > *")!;
    expect(separator.className).toBe("ui-separator");
    expect(separator.getAttribute("data-orientation")).toBe("horizontal");
    expect(separator.getAttribute("role")).toBe("none");
  });

  it("renders a vertical line", () => {
    const { container } = render(<Separator orientation="vertical" />);
    const separator = container.querySelector<HTMLElement>(":scope > *")!;
    expect(separator.getAttribute("data-orientation")).toBe("vertical");
  });

  it("announces a semantic separator", () => {
    render(<Separator decorative={false} />);
    const separator = screen.getByRole("separator");
    expect(separator.getAttribute("aria-orientation")).toBe("horizontal");
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(<Separator unstyled className="own" />);
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("own");
  });
});
