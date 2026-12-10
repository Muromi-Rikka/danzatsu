import { Progress, ProgressIndicator, ProgressTrack } from "@danzatsu/agent-ui-solid/progress";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "22px", width: "100%", "max-width": "420px" }}>
      <div style={{ display: "grid", gap: "8px" }}>
        <div style={{ display: "flex", "justify-content": "space-between" }}>
          <span style={{ "font-size": "14px", "font-weight": 600 }}>Indexing documents</span>
          <span style={{ "font-size": "13px", opacity: 0.6 }}>42%</span>
        </div>
        <Progress value={42} max={100} aria-label="Indexing documents">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
      <div style={{ display: "grid", gap: "8px" }}>
        <div style={{ display: "flex", "justify-content": "space-between" }}>
          <span style={{ "font-size": "14px", "font-weight": 600 }}>Uploading fixtures</span>
          <span style={{ "font-size": "13px", opacity: 0.6 }}>100%</span>
        </div>
        <Progress value={100} max={100} aria-label="Uploading fixtures">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
      <div style={{ display: "grid", gap: "8px" }}>
        <div style={{ display: "flex", "justify-content": "space-between" }}>
          <span style={{ "font-size": "14px", "font-weight": 600 }}>
            Waiting for the first byte
          </span>
          <span style={{ "font-size": "13px", opacity: 0.6 }}>calculating</span>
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
