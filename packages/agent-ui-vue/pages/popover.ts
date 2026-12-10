import { defineComponent, h } from "vue";
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@danzatsu/agent-ui-vue/popover";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "16px", width: "100%", maxWidth: "460px" } }, [
        h(
          "div",
          {
            style: {
              border: "1px solid var(--dz-border, rgba(0, 0, 0, 0.12))",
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
                  h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Run 142"),
                  h(
                    "div",
                    { style: { fontSize: "13px", opacity: 0.6 } },
                    "checkout agent · 4m 12s",
                  ),
                ]),
                h(Popover, null, {
                  default: () => [
                    h(PopoverTrigger, null, { default: () => "Show details" }),
                    h(PopoverContent, null, {
                      default: () => [
                        h(PopoverHeader, null, {
                          default: () => [
                            h(PopoverTitle, null, { default: () => "Run 142" }),
                            h(PopoverDescription, null, {
                              default: () =>
                                "Started by Mira from the checkout agent, 4 minutes ago.",
                            }),
                          ],
                        }),
                        h("div", { style: { display: "grid", gap: "6px", fontSize: "13px" } }, [
                          h(
                            "div",
                            { style: { display: "flex", justifyContent: "space-between" } },
                            [
                              h("span", null, "Tokens"),
                              h("span", { style: { opacity: 0.6 } }, "18,204"),
                            ],
                          ),
                          h(
                            "div",
                            { style: { display: "flex", justifyContent: "space-between" } },
                            [
                              h("span", null, "Cost"),
                              h("span", { style: { opacity: 0.6 } }, "$0.42"),
                            ],
                          ),
                          h(
                            "div",
                            { style: { display: "flex", justifyContent: "space-between" } },
                            [
                              h("span", null, "Retries"),
                              h("span", { style: { opacity: 0.6 } }, "1"),
                            ],
                          ),
                        ]),
                      ],
                    }),
                  ],
                }),
              ],
            ),
            h(
              "div",
              { style: { fontSize: "14px", opacity: 0.7 } },
              "Waiting on a review decision before the final handoff.",
            ),
          ],
        ),
      ]);
  },
});
