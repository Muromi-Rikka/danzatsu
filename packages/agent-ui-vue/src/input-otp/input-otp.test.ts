import { describe, expect, it, vi } from "vitest";
import { defineComponent, h, type PropType } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "./input-otp";

const CodeField = defineComponent({
  name: "CodeField",
  props: {
    value: { type: String, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: string) => void>,
      default: undefined,
    },
  },
  setup(props) {
    return () =>
      h(
        InputOTP,
        { maxLength: 4, value: props.value, onValueChange: props.onValueChange },
        {
          default: () => [
            h(InputOTPGroup, null, {
              default: () => [h(InputOTPSlot, { index: 0 }), h(InputOTPSlot, { index: 1 })],
            }),
            h(InputOTPSeparator),
            h(InputOTPGroup, null, {
              default: () => [h(InputOTPSlot, { index: 2 }), h(InputOTPSlot, { index: 3 })],
            }),
          ],
        },
      );
  },
});

describe("InputOTP", () => {
  it("renders groups and slots with base classes and a separator", () => {
    const mounted = render(CodeField);
    const container = mounted.container;
    expect(container.querySelector(".ui-input-otp")).not.toBeNull();
    expect(container.querySelectorAll(".ui-input-otp__group")).toHaveLength(2);
    expect(container.querySelectorAll(".ui-input-otp__slot")).toHaveLength(4);
    expect(container.querySelector(".ui-input-otp__separator")).not.toBeNull();
    expect(screen.getByRole("textbox")).toBeTruthy();
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const view = render(InputOTP, {
      props: { maxLength: 4, className: "own" },
      slots: {
        default: () => [
          h(
            InputOTPGroup,
            { className: "group" },
            {
              default: () => [h(InputOTPSlot, { index: 0, className: "slot" })],
            },
          ),
        ],
      },
    });
    expect(view.container.querySelector(".ui-input-otp")?.className).toBe("ui-input-otp own");
    expect(view.container.querySelector(".ui-input-otp__group")?.className).toBe(
      "ui-input-otp__group group",
    );
    expect(view.container.querySelector(".ui-input-otp__slot")?.className).toBe(
      "ui-input-otp__slot slot",
    );
    view.unmount();
    const second = render(InputOTP, {
      props: { maxLength: 4, className: "own", unstyled: true },
      slots: {
        default: () => [
          h(
            InputOTPGroup,
            { className: "group", unstyled: true },
            {
              default: () => [h(InputOTPSlot, { index: 0, className: "slot", unstyled: true })],
            },
          ),
        ],
      },
    });
    expect(second.container.querySelector(".own")?.className).toBe("own");
    expect(second.container.querySelector(".group")?.className).toBe("group");
    expect(second.container.querySelector(".slot")?.className).toBe("slot");
  });

  it("reports typed values from uncontrolled input", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(CodeField, { props: { onValueChange } });
    const input = screen.getByRole<HTMLInputElement>("textbox");
    await user.type(input, "12");
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("12");
    expect(input.value).toBe("12");
  });

  it("keeps the controlled value while reporting typed text", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(CodeField, { props: { value: "98", onValueChange } });
    const input = screen.getByRole<HTMLInputElement>("textbox");
    expect(input.value).toBe("98");
    await user.type(input, "12");
    expect(onValueChange).toHaveBeenCalled();
    expect(input.value).toBe("98");
  });

  it("caps the value at maxLength and marks disabled input", async () => {
    const user = userEvent.setup();
    const first = render(InputOTP, {
      props: { maxLength: 4 },
      slots: {
        default: () => [
          h(InputOTPGroup, null, {
            default: () => [
              h(InputOTPSlot, { index: 0 }),
              h(InputOTPSlot, { index: 1 }),
              h(InputOTPSlot, { index: 2 }),
              h(InputOTPSlot, { index: 3 }),
            ],
          }),
        ],
      },
    });
    const input = screen.getByRole<HTMLInputElement>("textbox");
    await user.type(input, "123456");
    expect(input.value.length).toBeLessThanOrEqual(4);
    first.unmount();
    render(InputOTP, {
      props: { maxLength: 4, disabled: true },
      slots: {
        default: () => [
          h(InputOTPGroup, null, {
            default: () => [
              h(InputOTPSlot, { index: 0 }),
              h(InputOTPSlot, { index: 1 }),
              h(InputOTPSlot, { index: 2 }),
              h(InputOTPSlot, { index: 3 }),
            ],
          }),
        ],
      },
    });
    expect(screen.getByRole<HTMLInputElement>("textbox")).toBeDisabled();
  });
});
