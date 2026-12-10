import { defineComponent, h } from "vue";
import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup } from "@danzatsu/agent-ui-vue/avatar";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "16px", width: "100%", maxWidth: "520px" } }, [
        h("div", { style: { display: "flex", alignItems: "center", gap: "12px" } }, [
          h(
            Avatar,
            { size: "lg", "aria-label": "Ada Lovelace" },
            {
              default: () => [h(AvatarFallback, null, { default: () => "AL" }), h(AvatarBadge)],
            },
          ),
          h("div", { style: { display: "grid", gap: "2px" } }, [
            h("span", { style: { fontSize: "13px", fontWeight: 600 } }, "Ada Lovelace"),
            h(
              "span",
              { style: { fontSize: "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" } },
              "Orchestrator · online",
            ),
          ]),
        ]),
        h("div", { style: { display: "flex", alignItems: "center", gap: "12px" } }, [
          h(AvatarGroup, null, {
            default: () => [
              h(
                Avatar,
                { "aria-label": "Grace Hopper" },
                {
                  default: () => h(AvatarFallback, null, { default: () => "GH" }),
                },
              ),
              h(
                Avatar,
                { "aria-label": "Linus Torvalds" },
                {
                  default: () => h(AvatarFallback, null, { default: () => "LT" }),
                },
              ),
              h(
                Avatar,
                { "aria-label": "Sam Altman" },
                {
                  default: () => h(AvatarFallback, null, { default: () => "SA" }),
                },
              ),
            ],
          }),
          h(
            "span",
            { style: { fontSize: "13px", color: "var(--dz-muted, rgba(0, 0, 0, 0.45))" } },
            "4 agents in this run",
          ),
        ]),
      ]);
  },
});
