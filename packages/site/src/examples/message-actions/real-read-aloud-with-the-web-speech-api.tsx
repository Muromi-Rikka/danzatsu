import { useEffect, useRef, useState } from "react";
import { MessageActions } from "@danzatsu/agent-ui-blocks/message-actions";

const TEXT =
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.";

export default function Example() {
  const [speaking, setSpeaking] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const onSpeak = (play: boolean) => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    setSpeaking(play);
    if (!play) return;
    // Mirrors the utterance's onend: the bar settles once reading finishes.
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setSpeaking(false);
    }, 4200);
  };

  return (
    <div style={{ display: "grid", gap: 12, width: "100%", maxWidth: 520 }}>
      <p style={{ display: "block", maxWidth: 480 }}>{TEXT}</p>
      <MessageActions
        text={TEXT}
        actions={["copy", "speak"]}
        speaking={speaking}
        onSpeak={onSpeak}
      />
      <p>{speaking ? "Reading aloud… click the speaker to stop." : "Read aloud"}</p>
    </div>
  );
}
