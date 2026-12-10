import { Progress, ProgressIndicator, ProgressTrack } from "@danzatsu/agent-ui/progress";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: 22, width: "100%", maxWidth: 420 }}>
      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Indexing documents</span>
          <span style={{ fontSize: 13, opacity: 0.6 }}>42%</span>
        </div>
        <Progress value={42} max={100} aria-label="Indexing documents">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Uploading fixtures</span>
          <span style={{ fontSize: 13, opacity: 0.6 }}>100%</span>
        </div>
        <Progress value={100} max={100} aria-label="Uploading fixtures">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>Waiting for the first byte</span>
          <span style={{ fontSize: 13, opacity: 0.6 }}>calculating</span>
        </div>
        <Progress aria-label="Waiting for the first byte">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
    </div>
  );
}
