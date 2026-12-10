import { defineComponent, h } from "vue";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@danzatsu/agent-ui-vue/input-otp";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "16px" } }, [
        h(
          InputOTP,
          { maxLength: 4, defaultValue: "9351", "aria-label": "Filled code" },
          {
            default: () =>
              h(InputOTPGroup, null, {
                default: () => [
                  h(InputOTPSlot, { index: 0 }),
                  h(InputOTPSlot, { index: 1 }),
                  h(InputOTPSlot, { index: 2 }),
                  h(InputOTPSlot, { index: 3 }),
                ],
              }),
          },
        ),
        h(
          InputOTP,
          { maxLength: 4, defaultValue: "12", "aria-label": "Disabled code", disabled: true },
          {
            default: () =>
              h(InputOTPGroup, null, {
                default: () => [
                  h(InputOTPSlot, { index: 0 }),
                  h(InputOTPSlot, { index: 1 }),
                  h(InputOTPSlot, { index: 2 }),
                  h(InputOTPSlot, { index: 3 }),
                ],
              }),
          },
        ),
      ]);
  },
});
