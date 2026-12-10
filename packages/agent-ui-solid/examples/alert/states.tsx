import { Alert, AlertDescription, AlertTitle } from "@danzatsu/agent-ui-solid/alert";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "12px", "max-width": "400px" }}>
      <Alert>
        <AlertTitle>Heads up</AlertTitle>
        <AlertDescription>Two runs are queued behind this one.</AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <AlertTitle>Run failed</AlertTitle>
        <AlertDescription>
          The merge stopped after 1,312 duplicates because the API rate limit was reached.
        </AlertDescription>
      </Alert>
    </div>
  );
}
