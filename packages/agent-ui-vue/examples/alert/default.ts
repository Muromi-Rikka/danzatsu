import { defineComponent, h } from "vue";
import { Alert, AlertDescription, AlertTitle } from "@danzatsu/agent-ui-vue/alert";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Alert,
        { style: { maxWidth: "400px" } },
        {
          default: () => [
            h(AlertTitle, null, { default: () => "Approval needed" }),
            h(AlertDescription, null, {
              default: () =>
                "This run wants to deploy to production. Nothing changes until you approve it.",
            }),
          ],
        },
      );
  },
});
