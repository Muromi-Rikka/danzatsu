import { defineComponent, h } from "vue";
import { Alert, AlertDescription, AlertTitle } from "@danzatsu/agent-ui-vue/alert";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "12px", maxWidth: "400px" } }, [
        h(Alert, null, {
          default: () => [
            h(AlertTitle, null, { default: () => "Heads up" }),
            h(AlertDescription, null, { default: () => "Two runs are queued behind this one." }),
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
                  "The merge stopped after 1,312 duplicates because the API rate limit was reached.",
              }),
            ],
          },
        ),
      ]);
  },
});
