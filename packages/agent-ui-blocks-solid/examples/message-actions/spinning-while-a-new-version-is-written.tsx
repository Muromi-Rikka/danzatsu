import { createSignal, onSettled } from "solid-js";
import { MessageActions, MessageText } from "@danzatsu/agent-ui-blocks-solid/message-actions";

const VERSIONS = [
  "Version 2.4 adds shared workspaces, cuts sync time in half and fixes the export bug on Windows.",
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.",
  "In short: teams can now share a workspace, syncing takes half as long and Windows exports are fixed.",
];

export default function Example() {
  const [version, setVersion] = createSignal(0);
  const [count, setCount] = createSignal(1);
  const [writing, setWriting] = createSignal(false);
  let timer: number | null = null;

  onSettled(() => () => {
    if (timer !== null) window.clearTimeout(timer);
  });

  const regenerate = () => {
    if (writing()) return;
    setWriting(() => true);
    timer = window.setTimeout(() => {
      timer = null;
      setWriting(() => false);
      const next = Math.min(VERSIONS.length, count() + 1);
      setCount(() => next);
      setVersion(() => next - 1);
    }, 1200);
  };

  return (
    <div style={{ display: "grid", gap: "12px", width: "100%", "max-width": "520px" }}>
      <MessageText version={version()}>{VERSIONS[version()]}</MessageText>
      <MessageActions
        text={VERSIONS[version()]}
        versions={count()}
        version={version()}
        onVersionChange={setVersion}
        onRegenerate={regenerate}
        regenerating={writing()}
      />
    </div>
  );
}
