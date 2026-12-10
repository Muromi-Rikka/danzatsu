import { defineComponent, h } from "vue";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@danzatsu/agent-ui-vue/tabs";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { width: "100%", maxWidth: "440px" } }, [
        h(
          Tabs,
          { defaultValue: "overview" },
          {
            default: () => [
              h(
                TabsList,
                { "aria-label": "Project sections" },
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
                { value: "overview" },
                {
                  default: () =>
                    "The agent reads 128 files, drafts a plan and asks for approval before it writes.",
                },
              ),
              h(
                TabsContent,
                { value: "activity" },
                {
                  default: () =>
                    "Twelve tool calls, two retries and one approval. The longest call took forty seconds.",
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
        ),
      ]);
  },
});
