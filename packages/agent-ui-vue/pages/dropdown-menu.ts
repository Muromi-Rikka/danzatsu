import { defineComponent, h } from "vue";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-vue/dropdown-menu";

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
              gap: "12px",
            },
          },
          [
            h(
              "div",
              { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
              [
                h("div", null, [
                  h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Runs"),
                  h("div", { style: { fontSize: "13px", opacity: 0.6 } }, "142 total · 3 waiting"),
                ]),
                h(DropdownMenu, null, {
                  default: () => [
                    h(DropdownMenuTrigger, null, { default: () => "Actions" }),
                    h(DropdownMenuContent, null, {
                      default: () => [
                        h(DropdownMenuLabel, null, { default: () => "Run 142" }),
                        h(DropdownMenuItem, null, {
                          default: () => [
                            "Rerun",
                            h(DropdownMenuShortcut, null, { default: () => "R" }),
                          ],
                        }),
                        h(DropdownMenuItem, null, { default: () => "Copy run ID" }),
                        h(DropdownMenuItem, null, { default: () => "Open trace" }),
                        h(DropdownMenuSeparator),
                        h(
                          DropdownMenuItem,
                          { variant: "destructive" },
                          {
                            default: () => "Delete run",
                          },
                        ),
                      ],
                    }),
                  ],
                }),
              ],
            ),
            h("div", { style: { display: "grid", gap: "8px", fontSize: "14px" } }, [
              h("span", null, "#142 · checkout agent · running"),
              h("span", null, "#141 · docs agent · passed"),
              h("span", null, "#140 · release checks · passed"),
            ]),
          ],
        ),
      ]);
  },
});
