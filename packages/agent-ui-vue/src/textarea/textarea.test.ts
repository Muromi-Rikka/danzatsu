import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Textarea } from "./textarea";

describe("Textarea", () => {
  it("renders the base class and forwards native props", () => {
    render(Textarea, {
      props: { "aria-label": "Notes", placeholder: "Say more", rows: 4, "aria-invalid": "true" },
    });
    const textarea = screen.getByRole("textbox", { name: "Notes" });
    expect(textarea.className).toBe("ui-textarea");
    expect(textarea.getAttribute("placeholder")).toBe("Say more");
    expect(textarea.getAttribute("rows")).toBe("4");
    expect(textarea.getAttribute("aria-invalid")).toBe("true");
  });

  it("forwards the initial value", () => {
    render(Textarea, { props: { "aria-label": "Notes", defaultValue: "Hello" } });
    expect(screen.getByRole("textbox", { name: "Notes" }).textContent).toBe("Hello");
  });

  it("reports typed values through onValueChange", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(Textarea, { props: { "aria-label": "Notes", onValueChange } });
    await user.type(screen.getByRole("textbox", { name: "Notes" }), "abc");
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("abc");
  });

  it("drops every ui- class when unstyled", () => {
    render(Textarea, {
      props: { unstyled: true, className: "own", "aria-label": "Notes" },
    });
    expect(screen.getByRole("textbox", { name: "Notes" }).className).toBe("own");
  });
});
