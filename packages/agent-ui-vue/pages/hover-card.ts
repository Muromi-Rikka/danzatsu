import { defineComponent, h } from "vue";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@danzatsu/agent-ui-vue/hover-card";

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
            h("div", { style: { fontSize: "15px", fontWeight: 600 } }, "Reviewers"),
            h("div", { style: { display: "grid", gap: "12px" } }, [
              h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
                h(
                  "span",
                  {
                    style: {
                      width: "28px",
                      height: "28px",
                      borderRadius: "999px",
                      background: "rgba(0, 0, 0, 0.08)",
                      display: "grid",
                      placeItems: "center",
                      fontSize: "12px",
                    },
                  },
                  "MC",
                ),
                h(HoverCard, null, {
                  default: () => [
                    h(HoverCardTrigger, null, { default: () => "@mira" }),
                    h(HoverCardContent, null, {
                      default: () => [
                        h("strong", null, "Mira Chen"),
                        h(
                          "p",
                          { style: { margin: "4px 0 0", opacity: 0.7 } },
                          "Reviews agent runs for the platform team and owns the approval rules.",
                        ),
                      ],
                    }),
                  ],
                }),
              ]),
              h("div", { style: { display: "flex", alignItems: "center", gap: "10px" } }, [
                h(
                  "span",
                  {
                    style: {
                      width: "28px",
                      height: "28px",
                      borderRadius: "999px",
                      background: "rgba(0, 0, 0, 0.08)",
                      display: "grid",
                      placeItems: "center",
                      fontSize: "12px",
                    },
                  },
                  "SI",
                ),
                h("span", { style: { fontSize: "14px" } }, "@sam · checkout agent"),
              ]),
            ]),
          ],
        ),
      ]);
  },
});
