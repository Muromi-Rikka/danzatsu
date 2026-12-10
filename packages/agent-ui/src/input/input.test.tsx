import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Input } from "./input";

describe("Input", () => {
  it("renders the base class and forwards native props", () => {
    render(<Input aria-label="Email" placeholder="you@example.com" type="email" />);
    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input.className).toBe("ui-input");
    expect(input.getAttribute("placeholder")).toBe("you@example.com");
    expect(input.getAttribute("type")).toBe("email");
  });

  it("forwards the initial value", () => {
    render(<Input aria-label="Name" defaultValue="Ada" />);
    expect(screen.getByRole("textbox", { name: "Name" }).getAttribute("value")).toBe("Ada");
  });

  it("reports typed values through onValueChange", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Input aria-label="Name" onValueChange={onValueChange} />);
    await user.type(screen.getByRole("textbox", { name: "Name" }), "abc");
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("abc");
  });

  it("drops every ui- class when unstyled and keeps the disabled state", () => {
    render(<Input unstyled className="own" aria-label="Name" disabled />);
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input.className).toBe("own");
    expect(input).toBeDisabled();
  });

  it("reacts when the disabled prop changes after render", () => {
    const { rerender } = render(<Input aria-label="Name" />);
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input).not.toBeDisabled();
    rerender(<Input aria-label="Name" disabled />);
    expect(input).toBeDisabled();
  });
});
