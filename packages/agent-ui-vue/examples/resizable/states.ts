import { defineComponent, h } from "vue";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@danzatsu/agent-ui-vue/resizable";

const panel = {
  display: "grid",
  placeItems: "center",
  height: "100%",
  padding: "12px",
  background: "#fafafa",
  color: "#18181b",
  fontSize: "13px",
};

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { width: "100%", maxWidth: "560px", height: "260px" } }, [
        h(
          ResizablePanelGroup,
          { direction: "vertical" },
          {
            default: () => [
              h(
                ResizablePanel,
                { defaultSize: 35, minSize: 15 },
                {
                  default: () => h("div", { style: panel }, "Tool output"),
                },
              ),
              h(ResizableHandle, { withHandle: true }),
              h(
                ResizablePanel,
                { defaultSize: 65, collapsible: true, collapsedSize: 6 },
                { default: () => h("div", { style: panel }, "Terminal (collapsible)") },
              ),
            ],
          },
        ),
      ]);
  },
});
