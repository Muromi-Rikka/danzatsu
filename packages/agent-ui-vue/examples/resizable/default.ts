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
  background: "#f4f4f5",
  color: "#18181b",
  fontSize: "13px",
};

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { width: "100%", maxWidth: "560px", height: "240px" } }, [
        h(ResizablePanelGroup, null, {
          default: () => [
            h(
              ResizablePanel,
              { defaultSize: 30 },
              {
                default: () => h("div", { style: panel }, "Files"),
              },
            ),
            h(ResizableHandle, { withHandle: true }),
            h(
              ResizablePanel,
              { defaultSize: 70 },
              {
                default: () => h("div", { style: panel }, "Preview"),
              },
            ),
          ],
        }),
      ]);
  },
});
