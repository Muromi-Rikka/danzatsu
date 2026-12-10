import { describe, expect, it, vi } from "vitest";
import { flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "./input-otp";

function CodeField(props: { onValueChange?: (value: string) => void; value?: string }) {
  return (
    <InputOTP maxLength={4} {...props}>
      <InputOTPGroup>
        <InputOTPSlot index={0} />
        <InputOTPSlot index={1} />
      </InputOTPGroup>
      <InputOTPSeparator />
      <InputOTPGroup>
        <InputOTPSlot index={2} />
        <InputOTPSlot index={3} />
      </InputOTPGroup>
    </InputOTP>
  );
}

describe("InputOTP", () => {
  it("renders groups and slots with base classes and a separator", () => {
    const { container } = render(() => <CodeField />);
    flush();
    expect(container.querySelector(".ui-input-otp")).not.toBeNull();
    expect(container.querySelectorAll(".ui-input-otp__group")).toHaveLength(2);
    expect(container.querySelectorAll(".ui-input-otp__slot")).toHaveLength(4);
    expect(container.querySelector(".ui-input-otp__separator")).not.toBeNull();
    expect(screen.getByRole("textbox")).toBeTruthy();
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const { container, unmount } = render(() => (
      <InputOTP maxLength={4} class="own">
        <InputOTPGroup class="group">
          <InputOTPSlot index={0} class="slot" />
        </InputOTPGroup>
      </InputOTP>
    ));
    flush();
    expect(container.querySelector(".ui-input-otp")?.className).toBe("ui-input-otp own");
    expect(container.querySelector(".ui-input-otp__group")?.className).toBe(
      "ui-input-otp__group group",
    );
    expect(container.querySelector(".ui-input-otp__slot")?.className).toBe(
      "ui-input-otp__slot slot",
    );
    unmount();
    const second = render(() => (
      <InputOTP maxLength={4} class="own" unstyled>
        <InputOTPGroup class="group" unstyled>
          <InputOTPSlot index={0} class="slot" unstyled />
        </InputOTPGroup>
      </InputOTP>
    ));
    flush();
    expect(second.container.querySelector(".own")?.className).toBe("own");
    expect(second.container.querySelector(".group")?.className).toBe("group");
    expect(second.container.querySelector(".slot")?.className).toBe("slot");
  });

  it("reports typed values from uncontrolled input", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => <CodeField onValueChange={onValueChange} />);
    flush();
    const input = screen.getByRole<HTMLInputElement>("textbox");
    await user.type(input, "12");
    expect(onValueChange).toHaveBeenCalled();
    expect(onValueChange.mock.calls.at(-1)?.[0]).toBe("12");
    expect(input.value).toBe("12");
  });

  it("keeps the controlled value while reporting typed text", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(() => <CodeField value="98" onValueChange={onValueChange} />);
    flush();
    const input = screen.getByRole<HTMLInputElement>("textbox");
    expect(input.value).toBe("98");
    await user.type(input, "12");
    expect(onValueChange).toHaveBeenCalled();
    expect(input.value).toBe("98");
  });

  it("caps the value at maxLength and marks disabled input", async () => {
    const user = userEvent.setup();
    const first = render(() => (
      <InputOTP maxLength={4}>
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
          <InputOTPSlot index={3} />
        </InputOTPGroup>
      </InputOTP>
    ));
    flush();
    const input = screen.getByRole<HTMLInputElement>("textbox");
    await user.type(input, "123456");
    expect(input.value.length).toBeLessThanOrEqual(4);
    first.unmount();
    render(() => (
      <InputOTP maxLength={4} disabled>
        <InputOTPGroup>
          <InputOTPSlot index={0} />
          <InputOTPSlot index={1} />
          <InputOTPSlot index={2} />
          <InputOTPSlot index={3} />
        </InputOTPGroup>
      </InputOTP>
    ));
    flush();
    expect(screen.getByRole<HTMLInputElement>("textbox")).toBeDisabled();
  });
});
