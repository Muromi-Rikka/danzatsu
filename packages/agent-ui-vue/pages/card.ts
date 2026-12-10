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
  name: "DzPage",
  setup() {
    return () =>
      h(
        Card,
        { style: { width: "100%", maxWidth: "420px" } },
        {
          default: () => [
            h(CardHeader, null, {
              default: () => [
                h(CardTitle, null, { default: () => "Migrate users table" }),
                h(CardDescription, null, {
                  default: () =>
                    "Split users into accounts and profiles on Postgres 17. The dry run on staging passed.",
                }),
                h(CardAction, null, { default: () => "Waiting" }),
              ],
            }),
            h(CardContent, null, {
              default: () =>
                "Read the schema and 14 migrations, wrote 0042_split_users, then ran it on staging without errors.",
            }),
            h(CardFooter, null, { default: () => "Claude Opus 5.5 · 6m 12s" }),
          ],
        },
      );
  },
});
