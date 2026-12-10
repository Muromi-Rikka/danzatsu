import { defineComponent, h } from "vue";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@danzatsu/agent-ui-vue/alert-dialog";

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
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                },
              },
              [
                h("div", null, [
                  h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Release 2.8"),
                  h(
                    "div",
                    { style: { fontSize: "13px", opacity: 0.6 } },
                    "12 checks passed · 0 blocking",
                  ),
                ]),
                h(AlertDialog, null, {
                  default: () => [
                    h(AlertDialogTrigger, null, { default: () => "Publish release" }),
                    h(AlertDialogContent, null, {
                      default: () => [
                        h(AlertDialogHeader, null, {
                          default: () => [
                            h(AlertDialogTitle, null, {
                              default: () => "Publish release 2.8?",
                            }),
                            h(AlertDialogDescription, null, {
                              default: () =>
                                "Every workspace receives the update as soon as it is published.",
                            }),
                          ],
                        }),
                        h(AlertDialogFooter, null, {
                          default: () => [
                            h(AlertDialogCancel, null, { default: () => "Cancel" }),
                            h(AlertDialogAction, null, { default: () => "Publish" }),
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
                {
                  style: { display: "flex", justifyContent: "space-between", fontSize: "14px" },
                },
                [
                  h("span", null, "Changes"),
                  h("span", { style: { opacity: 0.6 } }, "6 components"),
                ],
              ),
              h(
                "div",
                {
                  style: { display: "flex", justifyContent: "space-between", fontSize: "14px" },
                },
                [h("span", null, "Reviewers"), h("span", { style: { opacity: 0.6 } }, "Mira, Sam")],
              ),
            ]),
          ],
        ),
      ]);
  },
});
