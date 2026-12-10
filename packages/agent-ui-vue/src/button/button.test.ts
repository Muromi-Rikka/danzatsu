import { describe, expect, it, vi } from "vitest";
import { h, nextTick } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Button } from "./button";

describe("Button", () => {
  it("renders the default variant and size as data attributes", () => {
    render(Button, { slots: { default: () => "Save" } });
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.className).toBe("ui-button");
    expect(button.getAttribute("data-variant")).toBe("default");
    expect(button.getAttribute("data-size")).toBe("default");
  });

  it("keeps the caller's class beside the base class and switches variant and size", () => {
    render(Button, {
      props: { variant: "outline", size: "sm", className: "own" },
      slots: { default: () => "Save" },
    });
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.className).toBe("ui-button own");
    expect(button.getAttribute("data-variant")).toBe("outline");
    expect(button.getAttribute("data-size")).toBe("sm");
  });

  it("drops every ui- class when unstyled", () => {
    render(Button, {
      props: { unstyled: true, className: "own" },
      slots: { default: () => "Save" },
    });
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.className).toBe("own");
    expect(button.hasAttribute("data-variant")).toBe(false);
    expect(button.hasAttribute("data-size")).toBe(false);
  });

  it("renders the single child element when asChild is set", () => {
    render(Button, {
      props: { asChild: true, variant: "link" },
      slots: {
        render: ({ props }: { props: Record<string, unknown> }) =>
          h("a", { ...props, href: "/docs" }, "Docs"),
      },
    });
    const link = screen.getByRole("link", { name: "Docs" });
    expect(link.className).toBe("ui-button");
    expect(link.getAttribute("data-variant")).toBe("link");
    expect(link.getAttribute("href")).toBe("/docs");
  });

  it("runs onClick from the ui-sdk behavior and ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const view = render(Button, {
      props: { onClick },
      slots: { default: () => "Save" },
    });
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    await view.rerender({ onClick, disabled: true });
    await nextTick();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
