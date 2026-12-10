import { defineComponent, h } from "vue";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@danzatsu/agent-ui-vue/collapsible";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { width: "100%", maxWidth: "400px" } }, [
        h(
          Collapsible,
          { defaultOpen: true },
          {
            default: () => [
              h(CollapsibleTrigger, null, { default: () => "Show run details" }),
              h(CollapsibleContent, null, {
                default: () =>
                  h("div", { style: { display: "grid", gap: "8px", paddingTop: "12px" } }, [
                    h("span", null, "Tool calls: 14"),
                    h("span", null, "Approvals: 1"),
                    h("span", null, "Cached prompt: 82 percent"),
                  ]),
              }),
            ],
          },
        ),
      ]);
  },
});
