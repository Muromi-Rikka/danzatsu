import { defineComponent, h } from "vue";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@danzatsu/agent-ui-vue/sheet";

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
                  h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Workspace settings"),
                  h(
                    "div",
                    { style: { fontSize: "13px", opacity: 0.6 } },
                    "Notifications, members and billing",
                  ),
                ]),
                h(Sheet, null, {
                  default: () => [
                    h(SheetTrigger, null, { default: () => "Open settings" }),
                    h(SheetContent, null, {
                      default: () => [
                        h(SheetHeader, null, {
                          default: () => [
                            h(SheetTitle, null, { default: () => "Workspace settings" }),
                            h(SheetDescription, null, {
                              default: () => "Review the options that affect the whole team.",
                            }),
                          ],
                        }),
                        h(
                          "div",
                          {
                            style: {
                              display: "grid",
                              gap: "12px",
                              padding: "0 24px",
                              fontSize: "14px",
                            },
                          },
                          [
                            h(
                              "div",
                              { style: { display: "flex", justifyContent: "space-between" } },
                              [
                                h("span", null, "Run notifications"),
                                h("span", { style: { opacity: 0.6 } }, "Mentions only"),
                              ],
                            ),
                            h(
                              "div",
                              { style: { display: "flex", justifyContent: "space-between" } },
                              [
                                h("span", null, "Retention"),
                                h("span", { style: { opacity: 0.6 } }, "90 days"),
                              ],
                            ),
                            h(
                              "div",
                              { style: { display: "flex", justifyContent: "space-between" } },
                              [
                                h("span", null, "Plan"),
                                h("span", { style: { opacity: 0.6 } }, "Team"),
                              ],
                            ),
                          ],
                        ),
                        h(SheetFooter, null, {
                          default: () => h(SheetClose, null, { default: () => "Done" }),
                        }),
                      ],
                    }),
                  ],
                }),
              ],
            ),
            h(
              "div",
              { style: { fontSize: "14px", opacity: 0.6 } },
              "Changes apply to every member of Acme workspace.",
            ),
          ],
        ),
      ]);
  },
});
