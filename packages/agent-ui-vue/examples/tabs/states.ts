import { defineComponent, h } from "vue";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@danzatsu/agent-ui-vue/tabs";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Tabs,
        { defaultValue: "activity" },
        {
          default: () => [
            h(
              TabsList,
              { variant: "line", "aria-label": "Project sections" },
              {
                default: () => [
                  h(TabsTrigger, { value: "overview" }, { default: () => "Overview" }),
                  h(TabsTrigger, { value: "activity" }, { default: () => "Activity" }),
                  h(TabsTrigger, { value: "settings" }, { default: () => "Settings" }),
                ],
              },
            ),
            h(
              TabsContent,
              { value: "activity" },
              {
                default: () => "Twelve tool calls, two retries and one approval.",
              },
            ),
            h(
              TabsContent,
              { value: "overview" },
              {
                default: () => "The agent reads the repository and plans its run.",
              },
            ),
            h(
              TabsContent,
              { value: "settings" },
              {
                default: () => "Model, budget and approval gates for this project.",
              },
            ),
          ],
        },
      );
  },
});
