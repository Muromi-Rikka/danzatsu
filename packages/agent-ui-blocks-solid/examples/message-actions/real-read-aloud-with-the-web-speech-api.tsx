import { createSignal, onSettled } from "solid-js";
import { MessageActions } from "@danzatsu/agent-ui-blocks-solid/message-actions";

const TEXT =
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.";

export default function Example() {
  const [speaking, setSpeaking] = createSignal(false);
  let timer: number | null = null;

  onSettled(() => () => {
    if (timer !== null) window.clearTimeout(timer);
  });

  const onSpeak = (play: boolean) => {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
    setSpeaking(() => play);
    if (!play) return;
    // Mirrors the utterance's onend: the bar settles once reading finishes.
    timer = window.setTimeout(() => {
      timer = null;
      setSpeaking(() => false);
    }, 4200);
  };

  return (
    <div style={{ display: "grid", gap: "12px", width: "100%", "max-width": "520px" }}>
      <p style={{ display: "block", "max-width": "480px" }}>{TEXT}</p>
      <MessageActions
        text={TEXT}
        actions={["copy", "speak"]}
        speaking={speaking()}
        onSpeak={onSpeak}
      />
      <p>{speaking() ? "Reading aloud… click the speaker to stop." : "Read aloud"}</p>
    </div>
  );
}
