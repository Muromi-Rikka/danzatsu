import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { Badge } from "./badge";

describe("Badge", () => {
  it("renders the default variant", () => {
    render(<Badge>Beta</Badge>);
    const badge = screen.getByText("Beta");
    expect(badge.className).toBe("ui-badge");
    expect(badge.getAttribute("data-variant")).toBe("default");
  });

  it("keeps the caller's class and switches variant", () => {
    render(
      <Badge variant="outline" className="own">
        Beta
      </Badge>,
    );
    const badge = screen.getByText("Beta");
    expect(badge.className).toBe("ui-badge own");
    expect(badge.getAttribute("data-variant")).toBe("outline");
  });

  it("drops every ui- class when unstyled", () => {
    render(
      <Badge unstyled className="own">
        Beta
      </Badge>,
    );
    const badge = screen.getByText("Beta");
    expect(badge.className).toBe("own");
    expect(badge.hasAttribute("data-variant")).toBe(false);
  });

  it("forwards native props", () => {
    render(<Badge id="b1">Beta</Badge>);
    expect(screen.getByText("Beta").getAttribute("id")).toBe("b1");
  });
});
