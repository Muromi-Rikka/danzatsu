import { defineComponent, h } from "vue";
import { Avatar, AvatarBadge, AvatarFallback, AvatarGroup } from "@danzatsu/agent-ui-vue/avatar";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h("div", { style: { display: "grid", gap: "20px" } }, [
        h("div", { style: { display: "flex", alignItems: "center", gap: "12px" } }, [
          h(
            Avatar,
            { size: "sm", "aria-label": "Sam" },
            {
              default: () => h(AvatarFallback, null, { default: () => "SM" }),
            },
          ),
          h(
            Avatar,
            { "aria-label": "Ada Lovelace" },
            {
              default: () => h(AvatarFallback, null, { default: () => "AL" }),
            },
          ),
          h(
            Avatar,
            { size: "lg", "aria-label": "Grace Hopper" },
            {
              default: () => [h(AvatarFallback, null, { default: () => "GH" }), h(AvatarBadge)],
            },
          ),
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
          ],
        }),
      ]);
  },
});
