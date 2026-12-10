import { defineComponent, h } from "vue";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@danzatsu/agent-ui-vue/input-otp";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h(
        "div",
        {
          style: {
            display: "grid",
            gap: "14px",
            width: "100%",
            maxWidth: "420px",
            justifyItems: "start",
          },
        },
        [
          h("div", null, [
            h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Verify the new device"),
            h(
              "div",
              { style: { fontSize: "13px", opacity: 0.6 } },
              "Enter the six digit code sent to ada@northwind.dev.",
            ),
          ]),
          h(
            InputOTP,
            { maxLength: 6, defaultValue: "481", "aria-label": "Verification code" },
            {
              default: () => [
                h(InputOTPGroup, null, {
                  default: () => [
                    h(InputOTPSlot, { index: 0 }),
                    h(InputOTPSlot, { index: 1 }),
                    h(InputOTPSlot, { index: 2 }),
                  ],
                }),
                h(InputOTPSeparator),
                h(InputOTPGroup, null, {
                  default: () => [
                    h(InputOTPSlot, { index: 3 }),
                    h(InputOTPSlot, { index: 4 }),
                    h(InputOTPSlot, { index: 5 }),
                  ],
                }),
              ],
            },
          ),
          h(
            "div",
            { style: { fontSize: "12px", opacity: 0.6 } },
            "The code expires in 10 minutes.",
          ),
        ],
      );
  },
});
