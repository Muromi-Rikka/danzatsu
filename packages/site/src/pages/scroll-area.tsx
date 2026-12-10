import { ScrollArea } from "@danzatsu/agent-ui/scroll-area";

const entries = [
  ["09:41:02", "Started the migrate step"],
  ["09:41:07", "Read schema and 14 migrations"],
  ["09:41:19", "Wrote migration 0042_split_users"],
  ["09:41:31", "Dry run on staging – no errors"],
  ["09:42:04", "Waiting on approval"],
  ["09:42:38", "Approval granted by Dana"],
  ["09:42:40", "Migrated 18,240 rows in batches of 500"],
  ["09:43:11", "Rebuilt the accounts index"],
  ["09:43:28", "Verified counts on both tables"],
  ["09:43:52", "Backfilled profile rows from users"],
  ["09:44:03", "Dropped the mirrored columns"],
  ["09:44:21", "Ran the test suite – 214 passed"],
  ["09:44:40", "Deployed to production"],
  ["09:44:44", "Watching the error rate for 10 minutes"],
  ["09:45:01", "Error rate back to baseline"],
  ["09:45:12", "Closed the run"],
];

export default function Page() {
  return (
    <ScrollArea
      style={{
        width: "100%",
        maxWidth: 480,
        height: 380,
        border: "1px solid var(--dz-border, #e5e5e5)",
        borderRadius: 10,
      }}
    >
      <div style={{ padding: 16 }}>
        <span style={{ fontSize: 14, fontWeight: 600 }}>Run log</span>
        <div style={{ display: "grid", gap: 8, marginTop: 12, fontSize: 12 }}>
          {entries.map(([time, text]) => (
            <div key={time} style={{ display: "flex", gap: 12 }}>
              <span
                style={{
                  color: "var(--dz-muted, #71717a)",
                  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                  flex: "none",
                }}
              >
                {time}
              </span>
              <span>{text}</span>
            </div>
          ))}
        </div>
      </div>
    </ScrollArea>
  );
}
