import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Button } from "./button";

describe("Button", () => {
  it("renders the default variant and size as data attributes", () => {
    render(() => <Button>Save</Button>);
    flush();
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.className).toBe("ui-button");
    expect(button.getAttribute("data-variant")).toBe("default");
    expect(button.getAttribute("data-size")).toBe("default");
  });

  it("keeps the caller's class beside the base class and switches variant and size", () => {
    render(() => (
      <Button variant="outline" size="sm" class="own">
        Save
      </Button>
    ));
    flush();
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.className).toBe("ui-button own");
    expect(button.getAttribute("data-variant")).toBe("outline");
    expect(button.getAttribute("data-size")).toBe("sm");
  });

  it("drops every ui- class when unstyled", () => {
    render(() => (
      <Button unstyled class="own">
        Save
      </Button>
    ));
    flush();
    const button = screen.getByRole("button", { name: "Save" });
    expect(button.className).toBe("own");
    expect(button.hasAttribute("data-variant")).toBe(false);
    expect(button.hasAttribute("data-size")).toBe(false);
  });

  it("renders the single child element when asChild is set", () => {
    render(() => (
      <Button
        variant="link"
        render={(props) => (
          <a {...props} href="/docs">
            {props.children}
          </a>
        )}
      >
        Docs
      </Button>
    ));
    flush();
    const link = screen.getByRole("link", { name: "Docs" });
    expect(link.className).toBe("ui-button");
    expect(link.getAttribute("data-variant")).toBe("link");
    expect(link.getAttribute("href")).toBe("/docs");
  });

  it("runs onClick from the ui-sdk behavior and ignores presses while disabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { unmount } = render(() => <Button onClick={onClick}>Save</Button>);
    flush();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    unmount();
    render(() => (
      <Button onClick={onClick} disabled>
        Save
      </Button>
    ));
    flush();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Save" }).hasAttribute("data-disabled")).toBe(true);
  });
});
