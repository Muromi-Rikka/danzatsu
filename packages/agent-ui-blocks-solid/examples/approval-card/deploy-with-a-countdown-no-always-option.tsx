import { createSignal } from "solid-js";
import { ApprovalCard, type ApprovalStatus } from "@danzatsu/agent-ui-blocks-solid/approval-card";

interface DeployFact {
  label: string;
  value: string;
}

const FACTS: DeployFact[] = [
  { label: "Commit", value: "4f2c1e9 · main" },
  { label: "Migrations", value: "3 pending" },
  { label: "Rollback", value: "Revert the previous image" },
];

function RocketGlyph() {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M15 6.5c2-2 4-3.5 6-3.5 0 2-1.5 4-3.5 6-1 1-2.9 3.4-4.5 4l-1.5.5-1-1 .5-1.5c.6-1.6 3-3.5 4-4.5Z"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.5"
      />
      <path
        d="m13 15-1 5-2-2-3-2-2-3 2-2"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.5"
      />
    </svg>
  );
}

export default function Example() {
  const [status, setStatus] = createSignal<ApprovalStatus>("pending");
  const [note, setNote] = createSignal("The window closes when the countdown ends.");

  return (
    <ApprovalCard
      title="Deploy to production"
      description="main @ 4f2c1e9 · 3 migrations"
      risk="high"
      icon={<RocketGlyph />}
      allowAlways={false}
      expiresIn={90}
      status={status()}
      actions="card"
      details={FACTS}
      onApprove={() => {
        setNote("Approved – deploying the new image.");
        setStatus("approved");
      }}
      onDeny={() => {
        setNote("Declined – the deploy was stopped.");
        setStatus("denied");
      }}
      onExpire={() => {
        setNote("Expired – a new deploy request is needed.");
        setStatus("denied");
      }}
      preview={<span>{note()}</span>}
    />
  );
}
