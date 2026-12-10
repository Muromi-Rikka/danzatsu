import { useEffect, useRef, useState } from "react";
import { MessageActions, MessageText } from "@danzatsu/agent-ui-blocks/message-actions";

const VERSIONS = [
  "Version 2.4 adds shared workspaces, cuts sync time in half and fixes the export bug on Windows.",
  "Shared workspaces arrive in 2.4, sync is twice as fast, and exports on Windows work again.",
  "In short: teams can now share a workspace, syncing takes half as long and Windows exports are fixed.",
];

export default function Example() {
  const [version, setVersion] = useState(0);
  const [count, setCount] = useState(1);
  const [writing, setWriting] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const regenerate = () => {
    if (writing) return;
    setWriting(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setWriting(false);
      const next = Math.min(VERSIONS.length, count + 1);
      setCount(next);
      setVersion(next - 1);
    }, 1200);
  };

  return (
    <div style={{ display: "grid", gap: 12, width: "100%", maxWidth: 520 }}>
      <MessageText version={version}>{VERSIONS[version]}</MessageText>
      <MessageActions
        text={VERSIONS[version]}
        versions={count}
        version={version}
        onVersionChange={setVersion}
        onRegenerate={regenerate}
        regenerating={writing}
      />
    </div>
  );
}
