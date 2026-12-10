import { defineComponent, h } from "vue";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@danzatsu/agent-ui-vue/drawer";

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
            h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Recent runs"),
            h("div", { style: { display: "grid", gap: "10px" } }, [
              h(
                "div",
                { style: { display: "flex", justifyContent: "space-between", fontSize: "14px" } },
                [
                  h("span", null, "#142 · checkout agent"),
                  h("span", { style: { opacity: 0.6 } }, "running"),
                ],
              ),
              h(
                "div",
                { style: { display: "flex", justifyContent: "space-between", fontSize: "14px" } },
                [
                  h("span", null, "#141 · docs agent"),
                  h("span", { style: { opacity: 0.6 } }, "passed"),
                ],
              ),
            ]),
            h(Drawer, null, {
              default: () => [
                h(DrawerTrigger, null, { default: () => "Browse all runs" }),
                h(DrawerContent, null, {
                  default: () => [
                    h(DrawerHeader, null, {
                      default: () => [
                        h(DrawerTitle, null, { default: () => "All runs" }),
                        h(DrawerDescription, null, {
                          default: () => "Drag the sheet up for older activity.",
                        }),
                      ],
                    }),
                    h(
                      "div",
                      {
                        style: {
                          display: "grid",
                          gap: "10px",
                          padding: "0 24px",
                          fontSize: "14px",
                        },
                      },
                      [
                        h("span", null, "#140 · release checks"),
                        h("span", null, "#139 · docs agent"),
                        h("span", null, "#138 · checkout agent"),
                      ],
                    ),
                    h(DrawerFooter, null, {
                      default: () => [h(DrawerClose, null, { default: () => "Close" })],
                    }),
                  ],
                }),
              ],
            }),
          ],
        ),
      ]);
  },
});
