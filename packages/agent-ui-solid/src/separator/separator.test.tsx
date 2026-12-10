import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import { Separator } from "./separator";

describe("Separator", () => {
  it("renders a horizontal decorative line by default", () => {
    const { container } = render(() => <Separator />);
    flush();
    const separator = container.querySelector<HTMLElement>(":scope > *")!;
    expect(separator.className).toBe("ui-separator");
    expect(separator.getAttribute("data-orientation")).toBe("horizontal");
    expect(separator.getAttribute("role")).toBe("none");
  });

  it("renders a vertical line", () => {
    const { container } = render(() => <Separator orientation="vertical" />);
    flush();
    const separator = container.querySelector<HTMLElement>(":scope > *")!;
    expect(separator.getAttribute("data-orientation")).toBe("vertical");
  });

  it("announces a semantic separator", () => {
    render(() => <Separator decorative={false} />);
    flush();
    const separator = screen.getByRole("separator");
    expect(separator.getAttribute("aria-orientation")).toBe("horizontal");
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(() => <Separator unstyled class="own" />);
    flush();
    expect(container.querySelector<HTMLElement>(":scope > *")!.className).toBe("own");
  });

  it("reacts when the orientation changes after render", () => {
    const [orientation, setOrientation] = createSignal<"horizontal" | "vertical">("horizontal");
    const { container } = render(() => <Separator orientation={orientation()} />);
    flush();
    const separator = container.querySelector<HTMLElement>(":scope > *")!;
    expect(separator.getAttribute("data-orientation")).toBe("horizontal");
    setOrientation("vertical");
    flush();
    expect(separator.getAttribute("data-orientation")).toBe("vertical");
  });
});
