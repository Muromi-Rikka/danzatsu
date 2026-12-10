import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import { Separator } from "./separator";

describe("Separator", () => {
  it("renders a horizontal decorative line by default", () => {
    const mounted = render(Separator);
    const container = mounted.container;
    const separator = container.querySelector<HTMLElement>(":scope > *")!;
    expect(separator.className).toBe("ui-separator");
    expect(separator.getAttribute("data-orientation")).toBe("horizontal");
    expect(separator.getAttribute("role")).toBe("none");
  });

  it("renders a vertical line", () => {
    const mounted = render(Separator, { props: { orientation: "vertical" } });
    const container = mounted.container;
    const separator = container.querySelector<HTMLElement>(":scope > *")!;
    expect(separator.getAttribute("data-orientation")).toBe("vertical");
  });

  it("announces a semantic separator", () => {
    render(Separator, { props: { decorative: false } });
    const separator = screen.getByRole("separator");
    expect(separator.getAttribute("aria-orientation")).toBe("horizontal");
  });

  it("drops every ui- class when unstyled", () => {
    const mounted = render(Separator, { props: { unstyled: true, className: "own" } });
    const container = mounted.container;
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("own");
  });
});
