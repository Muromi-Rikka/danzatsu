import { createSignal } from "solid-js";
import {
  InlineDiff,
  type DiffSegment,
  type InlineDiffHandle,
} from "@danzatsu/agent-ui-blocks-solid/inline-diff";

const CHANGES: DiffSegment[] = [
  { type: "equal", text: "Our plan is " },
  { type: "change", remove: "very ", insert: "" },
  { type: "equal", text: "flexible and " },
  { type: "change", remove: "cheap", insert: "affordable" },
  { type: "equal", text: "." },
];

export default function Example() {
  const diff: { current: InlineDiffHandle | null } = { current: null };
  const [text, setText] = createSignal("Two edits are waiting for your call.");

  return (
    <div style={{ display: "grid", gap: "12px" }}>
      <InlineDiff
        ref={diff}
        changes={CHANGES}
        label="Suggested by AI · Make it shorter"
        onChange={setText}
        onDone={setText}
      />
      <div style={{ display: "grid", gap: "6px" }}>
        <span>{text()}</span>
        <button
          type="button"
          onClick={() => {
            setText("Two edits are waiting for your call.");
            diff.current?.reset();
          }}
        >
          Start over
        </button>
      </div>
    </div>
  );
}
