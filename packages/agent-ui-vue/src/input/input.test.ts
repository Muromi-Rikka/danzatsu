import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { Input } from "./input";

describe("Input", () => {
  it("reacts when the disabled prop changes after render", async () => {
    const disabled = ref(false);
    render(
      defineComponent({
        setup: () => () => h(Input, { "aria-label": "Reactive", disabled: disabled.value }),
      }),
    );
    const input = screen.getByRole("textbox", { name: "Reactive" });
    expect(input).not.toBeDisabled();
    disabled.value = true;
    await nextTick();
    expect(input).toBeDisabled();
  });

  it("renders the base class and forwards native props", () => {
    render(Input, {
      props: { "aria-label": "Email", placeholder: "you@example.com", type: "email" },
    });
    const input = screen.getByRole("textbox", { name: "Email" });
    expect(input.className).toBe("ui-input");
    expect(input.getAttribute("placeholder")).toBe("you@example.com");
    expect(input.getAttribute("type")).toBe("email");
  });

  it("forwards the initial value", () => {
    render(Input, { props: { "aria-label": "Name", defaultValue: "Ada" } });
    expect(screen.getByRole("textbox", { name: "Name" }).getAttribute("value")).toBe("Ada");
  });

  it("reports typed values through onValueChange", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(Input, { props: { "aria-label": "Name", onValueChange } });
    await user.type(screen.getByRole("textbox", { name: "Name" }), "abc");
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("abc");
  });

  it("drops every ui- class when unstyled and keeps the disabled state", () => {
    render(Input, {
      props: { unstyled: true, className: "own", "aria-label": "Name", disabled: true },
    });
    const input = screen.getByRole("textbox", { name: "Name" });
    expect(input.className).toBe("own");
    expect(input).toBeDisabled();
  });
});
