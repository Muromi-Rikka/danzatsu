import { defineComponent, h } from "vue";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@danzatsu/agent-ui-vue/input-otp";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        InputOTP,
        { maxLength: 6, "aria-label": "Verification code" },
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
      );
  },
});
