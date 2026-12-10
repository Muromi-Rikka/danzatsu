import { For, createSignal } from "solid-js";
import {
  ApprovalCard,
  type ApprovalDetail,
  type ApprovalStatus,
} from "@danzatsu/agent-ui-blocks-solid/approval-card";

const FILES = [
  "exports-2023-01.csv",
  "exports-2023-02.csv",
  "exports-2023-03.csv",
  "exports-2023-04.csv",
];

const RETAINED = FILES.slice(0, 2);

function FileGlyph() {
  return (
    <svg
      width="13"
      height="13"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      stroke-width="1.3"
      aria-hidden="true"
    >
      <path d="M4 1.8h5l3 3v10.4H4z" />
      <path d="M9 1.8v3h3" />
    </svg>
  );
}

export default function Example() {
  const [status, setStatus] = createSignal<ApprovalStatus>("pending");
  const [edited, setEdited] = createSignal(false);
  const shown = () => (edited() ? RETAINED : FILES);
  const details = (): ApprovalDetail[] => [
    { label: "Path", value: "/reports/2023" },
    { label: "Files", value: edited() ? "2 of 12 kept" : "12 files" },
  ];

  return (
    <ApprovalCard
      title="Delete 12 files"
      description="Old exports in /reports/2023"
      risk="high"
      status={status()}
      actions="card"
      details={details()}
      onApprove={() => {
        setStatus("approved");
      }}
      onDeny={() => {
        setStatus("denied");
      }}
      onEdit={() => {
        setEdited(true);
      }}
      preview={
        <div style={{ display: "grid", gap: "4px" }}>
          <For each={shown()}>
            {(file) => (
              <span style={{ display: "inline-flex", "align-items": "center", gap: "6px" }}>
                <FileGlyph />
                {file}
              </span>
            )}
          </For>
          {edited() ? null : (
            <span style={{ display: "inline-flex", "align-items": "center", gap: "6px" }}>
              <FileGlyph />
              +8 more
            </span>
          )}
        </div>
      }
    />
  );
}
