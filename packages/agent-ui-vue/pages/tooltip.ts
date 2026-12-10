import { defineComponent, h } from "vue";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@danzatsu/agent-ui-vue/tooltip";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "16px", width: "100%", maxWidth: "460px" } }, [
        h(
          "div",
          {
            style: {
              border: "1px solid rgba(0, 0, 0, 0.12)",
              borderRadius: "12px",
              padding: "20px",
              display: "grid",
              gap: "14px",
            },
          },
          [
            h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Run toolbar"),
            h(
              TooltipProvider,
              { delayDuration: 150 },
              {
                default: () =>
                  h("div", { style: { display: "flex", gap: "8px", flexWrap: "wrap" } }, [
                    h(Tooltip, null, {
                      default: () => [
                        h(TooltipTrigger, null, { default: () => "Rerun" }),
                        h(TooltipContent, null, { default: () => "Queue the same prompt again" }),
                      ],
                    }),
                    h(Tooltip, null, {
                      default: () => [
                        h(TooltipTrigger, null, { default: () => "Copy ID" }),
                        h(TooltipContent, null, {
                          default: () => "Copy the run ID to the clipboard",
                        }),
                      ],
                    }),
                    h(Tooltip, null, {
                      default: () => [
                        h(TooltipTrigger, null, { default: () => "Export" }),
                        h(TooltipContent, null, {
                          default: () => "Download the full trace as JSON",
                        }),
                      ],
                    }),
                  ]),
              },
            ),
            h(
              "div",
              { style: { fontSize: "13px", opacity: 0.6 } },
              "Hover a control to see what it does without leaving the run.",
            ),
          ],
        ),
      ]);
  },
});
