import { defineComponent, h } from "vue";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@danzatsu/agent-ui-vue/dialog";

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
            h(
              "div",
              { style: { display: "flex", alignItems: "center", justifyContent: "space-between" } },
              [
                h("div", null, [
                  h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Acme workspace"),
                  h("div", { style: { fontSize: "13px", opacity: 0.6 } }, "12 members · private"),
                ]),
                h(Dialog, null, {
                  default: () => [
                    h(DialogTrigger, null, { default: () => "Edit workspace" }),
                    h(DialogContent, null, {
                      default: () => [
                        h(DialogHeader, null, {
                          default: () => [
                            h(DialogTitle, null, { default: () => "Edit workspace" }),
                            h(DialogDescription, null, {
                              default: () =>
                                "The display name is shown in the sidebar, notifications and shared links.",
                            }),
                          ],
                        }),
                        h("div", { style: { display: "grid", gap: "10px", padding: "0 24px" } }, [
                          h("div", { style: { display: "grid", gap: "4px" } }, [
                            h(
                              "span",
                              { style: { fontSize: "13px", fontWeight: 500 } },
                              "Display name",
                            ),
                            h(
                              "span",
                              { style: { fontSize: "14px", opacity: 0.65 } },
                              "Acme workspace",
                            ),
                          ]),
                          h("div", { style: { display: "grid", gap: "4px" } }, [
                            h(
                              "span",
                              { style: { fontSize: "13px", fontWeight: 500 } },
                              "Visibility",
                            ),
                            h(
                              "span",
                              { style: { fontSize: "14px", opacity: 0.65 } },
                              "Private — only invited members can open it.",
                            ),
                          ]),
                        ]),
                        h(DialogFooter, null, {
                          default: () => [
                            h(DialogClose, null, { default: () => "Cancel" }),
                            h(DialogClose, null, { default: () => "Save changes" }),
                          ],
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            ),
            h("div", { style: { display: "grid", gap: "8px" } }, [
              h(
                "div",
                { style: { display: "flex", justifyContent: "space-between", fontSize: "14px" } },
                [h("span", null, "Reviews"), h("span", { style: { opacity: 0.6 } }, "3 pending")],
              ),
              h(
                "div",
                { style: { display: "flex", justifyContent: "space-between", fontSize: "14px" } },
                [h("span", null, "Runs"), h("span", { style: { opacity: 0.6 } }, "142 this week")],
              ),
            ]),
          ],
        ),
      ]);
  },
});
