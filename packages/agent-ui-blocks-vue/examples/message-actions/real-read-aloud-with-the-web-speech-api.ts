import { defineComponent, h, onScopeDispose, shallowRef } from "vue";
import { MessageActions } from "@danzatsu/agent-ui-blocks-vue/message-actions";

const TEXT =
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.";

export default defineComponent({
  name: "Example",
  setup() {
    const speaking = shallowRef(false);
    let timer: number | null = null;

    onScopeDispose(() => {
      if (timer !== null) window.clearTimeout(timer);
    });

    const onSpeak = (play: boolean) => {
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
      speaking.value = play;
      if (!play) return;
      // Mirrors the utterance's onend: the bar settles once reading finishes.
      timer = window.setTimeout(() => {
        timer = null;
        speaking.value = false;
      }, 4200);
    };

    return () =>
      h("div", { style: { display: "grid", gap: "12px", width: "100%", maxWidth: "520px" } }, [
        h("p", { style: { display: "block", maxWidth: "480px" } }, [TEXT]),
        h(MessageActions, {
          text: TEXT,
          actions: ["copy", "speak"],
          speaking: speaking.value,
          onSpeak,
        }),
        h("p", null, [speaking.value ? "Reading aloud… click the speaker to stop." : "Read aloud"]),
      ]);
  },
});
