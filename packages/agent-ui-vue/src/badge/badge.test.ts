import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import { Badge } from "./badge";

describe("Badge", () => {
  it("renders the default variant", () => {
    render(Badge, { slots: { default: () => "Beta" } });
    const badge = screen.getByText("Beta");
    expect(badge.className).toBe("ui-badge");
    expect(badge.getAttribute("data-variant")).toBe("default");
  });

  it("keeps the caller's class and switches variant", () => {
    render(Badge, {
      props: { variant: "outline", className: "own" },
      slots: { default: () => "Beta" },
    });
    const badge = screen.getByText("Beta");
    expect(badge.className).toBe("ui-badge own");
    expect(badge.getAttribute("data-variant")).toBe("outline");
  });

  it("drops every ui- class when unstyled", () => {
    render(Badge, {
      props: { unstyled: true, className: "own" },
      slots: { default: () => "Beta" },
    });
    const badge = screen.getByText("Beta");
    expect(badge.className).toBe("own");
    expect(badge.hasAttribute("data-variant")).toBe(false);
  });

  it("forwards native props", () => {
    render(Badge, { props: { id: "b1" }, slots: { default: () => "Beta" } });
    expect(screen.getByText("Beta").getAttribute("id")).toBe("b1");
  });
});
