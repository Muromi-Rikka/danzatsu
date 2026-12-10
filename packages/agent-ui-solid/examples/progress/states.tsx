import { Progress, ProgressIndicator, ProgressTrack } from "@danzatsu/agent-ui-solid/progress";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "20px", width: "340px" }}>
      <div style={{ display: "grid", gap: "8px" }}>
        <span>Completed</span>
        <Progress value={100} max={100} aria-label="Completed">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
      <div style={{ display: "grid", gap: "8px" }}>
        <span>Waiting for the first byte</span>
        <Progress aria-label="Waiting for the first byte">
          <ProgressTrack>
            <ProgressIndicator />
          </ProgressTrack>
        </Progress>
      </div>
    </div>
  );
}
