import { defineComponent, h } from "vue";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@danzatsu/agent-ui-vue/card";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Card,
        { style: { maxWidth: "360px" } },
        {
          default: () => [
            h(CardHeader, null, {
              default: () => [
                h(CardTitle, null, { default: () => "Billing sync" }),
                h(CardDescription, null, {
                  default: () => "Rate limit on Stripe after 1,284 invoices.",
                }),
                h(CardAction, null, { default: () => "Failed" }),
              ],
            }),
            h(CardContent, null, {
              default: () =>
                "Invoices 1,001–1,284 synced. The remaining 96 stopped when the API returned 429.",
            }),
            h(CardFooter, null, { default: () => "Retried 2 times · 3m ago" }),
          ],
        },
      );
  },
});
