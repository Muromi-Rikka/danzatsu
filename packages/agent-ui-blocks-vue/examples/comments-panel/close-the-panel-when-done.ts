import { defineComponent, h, shallowRef } from "vue";
import { CommentsPanel, type PanelComment } from "@danzatsu/agent-ui-blocks-vue/comments-panel";

const avatar = (initials: string, from: string, to: string): string =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="g" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="24" height="24" fill="url(#g)"/><text x="12" y="16" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" font-weight="600" fill="rgba(255,255,255,0.95)">${initials}</text></svg>`,
  )}`;

const COMMENTS: PanelComment[] = [
  {
    id: "1",
    author: { name: "Mara Lindqvist", avatar: avatar("ML", "#5b9dff", "#2f6bff") },
    createdAt: Date.now() - 2 * 60_000,
    text: "Should we mention the launch discount in the hero too?",
  },
  {
    id: "2",
    author: { name: "Sofia Marin", avatar: avatar("SM", "#f04438", "#c2341f") },
    createdAt: Date.now() - 9 * 60_000,
    text: "Can we ship this before Friday?",
  },
];

export default defineComponent({
  name: "Example",
  setup() {
    const open = shallowRef(true);

    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "100%", maxWidth: "420px" } }, [
        open.value
          ? h(CommentsPanel, {
              comments: COMMENTS,
              currentUser: { name: "Noah Keller", avatar: avatar("NK", "#0190fe", "#0160e2") },
              onClose: () => {
                open.value = false;
              },
            })
          : h("p", {}, "Comments panel closed. The page is clean for review."),
        !open.value
          ? h(
              "button",
              {
                type: "button",
                onClick: () => {
                  open.value = true;
                },
                style: { width: "fit-content" },
              },
              "Reopen comments",
            )
          : null,
      ]);
  },
});
