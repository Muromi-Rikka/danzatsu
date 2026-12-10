import { createSignal } from "solid-js";
import {
  InlineDiff,
  diffWords,
  type InlineDiffHandle,
} from "@danzatsu/agent-ui-blocks-solid/inline-diff";

const ORIGINAL =
  "Hi everyone, we are very excited to announce that the new dashboard is now available for all users. It loads a lot faster than before.";
const SUGGESTED =
  "Hi everyone, the new dashboard is now live for all users. It loads twice as fast.";

const EDITS = diffWords(ORIGINAL, SUGGESTED).filter((segment) => segment.type === "change").length;

export default function Example() {
  const diff: { current: InlineDiffHandle | null } = { current: null };
  const [text, setText] = createSignal(`${EDITS} edits suggested – accept them or undo.`);

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <InlineDiff
        ref={diff}
        original={ORIGINAL}
        suggested={SUGGESTED}
        label="Suggested by AI · Make it shorter"
        onChange={setText}
      />
      <div style={{ display: "flex", gap: "8px", "flex-wrap": "wrap", "align-items": "center" }}>
        <button type="button" onClick={() => diff.current?.acceptAll()}>
          Apply all {EDITS} edits
        </button>
        <button type="button" onClick={() => diff.current?.undo()}>
          Undo
        </button>
      </div>
      <span>{text()}</span>
    </div>
  );
}
