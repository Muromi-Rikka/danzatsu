import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import { Badge } from "./badge";

describe("Badge", () => {
  it("renders the default variant", () => {
    render(() => <Badge>Beta</Badge>);
    flush();
    const badge = screen.getByText("Beta");
    expect(badge.className).toBe("ui-badge");
    expect(badge.getAttribute("data-variant")).toBe("default");
  });

  it("keeps the caller's class and switches variant", () => {
    render(() => (
      <Badge variant="outline" class="own">
        Beta
      </Badge>
    ));
    flush();
    const badge = screen.getByText("Beta");
    expect(badge.className).toBe("ui-badge own");
    expect(badge.getAttribute("data-variant")).toBe("outline");
  });

  it("drops every ui- class when unstyled", () => {
    render(() => (
      <Badge unstyled class="own">
        Beta
      </Badge>
    ));
    flush();
    const badge = screen.getByText("Beta");
    expect(badge.className).toBe("own");
    expect(badge.hasAttribute("data-variant")).toBe(false);
  });

  it("forwards native props", () => {
    render(() => <Badge id="b1">Beta</Badge>);
    flush();
    expect(screen.getByText("Beta").getAttribute("id")).toBe("b1");
  });

  it("reacts when the variant changes after render", () => {
    const [variant, setVariant] = createSignal<"default" | "destructive">("default");
    render(() => <Badge variant={variant()}>Beta</Badge>);
    flush();
    const badge = screen.getByText("Beta");
    expect(badge.getAttribute("data-variant")).toBe("default");
    setVariant("destructive");
    flush();
    expect(badge.getAttribute("data-variant")).toBe("destructive");
  });
});
