import { Progress, ProgressIndicator, ProgressTrack } from "@danzatsu/agent-ui-solid/progress";

export default function Example() {
  return (
    <div style={{ width: "340px" }}>
      <Progress value={42} max={100} aria-label="Indexing documents">
        <ProgressTrack>
          <ProgressIndicator />
        </ProgressTrack>
      </Progress>
    </div>
  );
}
