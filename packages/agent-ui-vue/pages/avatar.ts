import { defineComponent, h } from "vue";
import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup } from "@danzatsu/agent-ui-vue/avatar";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "24px", width: "100%", maxWidth: "420px" } }, [
        h("div", { style: { display: "flex", alignItems: "center", gap: "16px" } }, [
          h(
            Avatar,
            { size: "lg", "aria-label": "Ada Lovelace" },
            {
              default: () => [h(AvatarFallback, null, { default: () => "AL" }), h(AvatarBadge)],
            },
          ),
          h("div", { style: { display: "grid", gap: "2px" } }, [
            h("span", { style: { fontSize: "15px", fontWeight: 600 } }, "Ada Lovelace"),
            h(
              "span",
              { style: { fontSize: "13px", color: "rgba(0, 0, 0, 0.45)" } },
              "Running billing sync",
            ),
          ]),
        ]),
        h(AvatarGroup, null, {
          default: () => [
            h(
              Avatar,
              { "aria-label": "Ada Lovelace" },
              {
                default: () => h(AvatarFallback, null, { default: () => "AL" }),
              },
            ),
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
      ]);
  },
});
