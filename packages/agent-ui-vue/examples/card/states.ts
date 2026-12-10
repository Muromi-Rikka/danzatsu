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
      h("div", { style: { display: "grid", gap: "12px", maxWidth: "320px" } }, [
        h(
          Card,
          { size: "sm" },
          {
            default: () => [
              h(CardHeader, null, {
                default: () => [
                  h(CardTitle, null, { default: () => "Ingest pipeline" }),
                  h(CardDescription, null, {
                    default: () => "Waiting on: which queue, Kafka or SQS?",
                  }),
                  h(CardAction, null, { default: () => "Waiting" }),
                ],
              }),
              h(CardContent, null, {
                default: () => "Read 3 config files and asked which queue to use.",
              }),
              h(CardFooter, null, { default: () => "4m ago" }),
            ],
          },
        ),
        h(
          Card,
          { size: "sm" },
          {
            default: () => [
              h(CardHeader, null, {
                default: () => [
                  h(CardTitle, null, { default: () => "Usage page" }),
                  h(CardDescription, null, {
                    default: () => "Shipped to Northwind and is watching the error rate.",
                  }),
                ],
              }),
              h(CardFooter, null, { default: () => "1m ago" }),
            ],
          },
        ),
      ]);
  },
});
