import { defineComponent, h } from "vue";
import { Alert, AlertDescription, AlertTitle } from "@danzatsu/agent-ui-vue/alert";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "16px", width: "100%", maxWidth: "520px" } }, [
        h(Alert, null, {
          default: () => [
            h(AlertTitle, null, { default: () => "Heads up" }),
            h(AlertDescription, null, {
              default: () =>
                "Two runs are queued behind this one. Pausing the queue keeps both in place.",
            }),
          ],
        }),
        h(
          Alert,
          { variant: "destructive" },
          {
            default: () => [
              h(AlertTitle, null, { default: () => "Run failed" }),
              h(AlertDescription, null, {
                default: () =>
                  "The merge stopped after 1,312 duplicates because the API rate limit was reached. Retry with a slower pace to finish the remaining 96 contacts.",
              }),
            ],
          },
        ),
      ]);
  },
});
