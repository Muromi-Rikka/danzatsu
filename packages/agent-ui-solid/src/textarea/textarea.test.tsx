import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Textarea } from "./textarea";

describe("Textarea", () => {
  it("renders the base class and forwards native props", () => {
    render(() => (
      <Textarea aria-label="Notes" placeholder="Say more" rows={4} aria-invalid="true" />
    ));
    flush();
    const textarea = screen.getByRole("textbox", { name: "Notes" });
    expect(textarea.className).toBe("ui-textarea");
    expect(textarea.getAttribute("placeholder")).toBe("Say more");
    expect(textarea.getAttribute("rows")).toBe("4");
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
  });

  it("forwards the initial value", () => {
    render(() => <Textarea aria-label="Notes" defaultValue="Hello" />);
    flush();
    expect(screen.getByRole("textbox", { name: "Notes" }).textContent).toBe("Hello");
  });

  it("reports typed values through onValueChange", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => <Textarea aria-label="Notes" onValueChange={onValueChange} />);
    flush();
    await user.type(screen.getByRole("textbox", { name: "Notes" }), "abc");
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("abc");
  });

  it("drops every ui- class when unstyled", () => {
    render(() => <Textarea unstyled class="own" aria-label="Notes" />);
    flush();
    expect(screen.getByRole("textbox", { name: "Notes" }).className).toBe("own");
  });

  it("reacts when the disabled prop changes after render", () => {
    const [disabled, setDisabled] = createSignal(false);
    render(() => <Textarea aria-label="Notes" disabled={disabled()} />);
    flush();
    const textarea = screen.getByRole("textbox", { name: "Notes" });
    expect(textarea).not.toBeDisabled();
    setDisabled(true);
    flush();
    expect(textarea).toBeDisabled();
  });
});
