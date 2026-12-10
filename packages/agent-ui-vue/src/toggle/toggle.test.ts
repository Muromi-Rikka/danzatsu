import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Toggle } from "./toggle";

describe("Toggle", () => {
  it("renders the ui-sdk toggle with default variant and size", () => {
    render(Toggle, { props: { "aria-label": "Bold" } });
    const control = screen.getByRole("button", { name: "Bold" });
    expect(control.className).toBe("ui-toggle");
    expect(control.getAttribute("data-variant")).toBe("default");
    expect(control.getAttribute("data-size")).toBe("default");
    expect(control.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the caller's class and switches variant and size; unstyled drops all", async () => {
    const view = render(Toggle, {
      props: { "aria-label": "Bold", variant: "outline", size: "sm", className: "own" },
    });
    expect(screen.getByRole("button").className).toBe("ui-toggle own");
    expect(screen.getByRole("button").getAttribute("data-variant")).toBe("outline");
    expect(screen.getByRole("button").getAttribute("data-size")).toBe("sm");
    await view.rerender({ "aria-label": "Bold", unstyled: true, className: "own" });
    expect(screen.getByRole("button").className).toBe("own");
    expect(screen.getByRole("button").hasAttribute("data-variant")).toBe(false);
    expect(screen.getByRole("button").hasAttribute("data-size")).toBe(false);
  });

  it("toggles uncontrolled state and reports onPressedChange", async () => {
    const user = userEvent.setup();
    const onPressedChange = vi.fn();
    render(Toggle, { props: { "aria-label": "Bold", onPressedChange } });
    await user.click(screen.getByRole("button"));
    expect(onPressedChange.mock.calls.at(-1)?.[0]).toBe(true);
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("true");
  });

  it("stays on the controlled pressed value while reporting the request", async () => {
    const user = userEvent.setup();
    const onPressedChange = vi.fn();
    render(Toggle, { props: { "aria-label": "Bold", pressed: true, onPressedChange } });
    await user.click(screen.getByRole("button"));
    expect(onPressedChange.mock.calls.at(-1)?.[0]).toBe(false);
    expect(screen.getByRole("button").getAttribute("aria-pressed")).toBe("true");
  });

  it("toggles from the keyboard and ignores presses while disabled", async () => {
    const user = userEvent.setup();
    render(Toggle, { props: { "aria-label": "Bold" } });
    const control = screen.getByRole("button");
    control.focus();
    await user.keyboard("{Enter}");
    expect(control.getAttribute("aria-pressed")).toBe("true");
    render(Toggle, { props: { "aria-label": "Disabled", disabled: true } });
    await user.click(screen.getByRole("button", { name: "Disabled" }));
    expect(screen.getByRole("button", { name: "Disabled" }).getAttribute("aria-pressed")).toBe(
      "false",
    );
  });
});
