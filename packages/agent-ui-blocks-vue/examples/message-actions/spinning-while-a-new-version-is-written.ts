import { defineComponent, h, onScopeDispose, shallowRef } from "vue";
import { MessageActions, MessageText } from "@danzatsu/agent-ui-blocks-vue/message-actions";

const VERSIONS = [
  "Version 2.4 adds shared workspaces, cuts sync time in half and fixes the export bug on Windows.",
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.",
  "In short: teams can now share a workspace, syncing takes half as long and Windows exports are fixed.",
];

export default defineComponent({
  name: "Example",
  setup() {
    const version = shallowRef(0);
    const count = shallowRef(1);
    const writing = shallowRef(false);
    let timer: number | null = null;

    onScopeDispose(() => {
      if (timer !== null) window.clearTimeout(timer);
    });

    const regenerate = () => {
      if (writing.value) return;
      writing.value = true;
      timer = window.setTimeout(() => {
        timer = null;
        writing.value = false;
        const next = Math.min(VERSIONS.length, count.value + 1);
        count.value = next;
        version.value = next - 1;
      }, 1200);
    };

    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "100%", maxWidth: "520px" } }, [
        h(
          MessageText,
          { version: version.value },
          {
            default: () => VERSIONS[version.value],
          },
        ),
        h(MessageActions, {
          text: VERSIONS[version.value],
          versions: count.value,
          version: version.value,
          onVersionChange: (next: number) => {
            version.value = next;
          },
          onRegenerate: regenerate,
          regenerating: writing.value,
        }),
      ]);
  },
});
