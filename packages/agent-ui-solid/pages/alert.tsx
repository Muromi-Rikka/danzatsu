import { Alert, AlertDescription, AlertTitle } from "@danzatsu/agent-ui-solid/alert";

export default function Page() {
  return (
    <div style={{ display: "grid", gap: "16px", width: "100%", "max-width": "520px" }}>
      <Alert>
        <AlertTitle>Heads up</AlertTitle>
        <AlertDescription>
          Two runs are queued behind this one. Pausing the queue keeps both in place.
        </AlertDescription>
      </Alert>
      <Alert variant="destructive">
        <AlertTitle>Run failed</AlertTitle>
        <AlertDescription>
          The merge stopped after 1,312 duplicates because the API rate limit was reached. Retry
          with a slower pace to finish the remaining 96 contacts.
        </AlertDescription>
      </Alert>
    </div>
  );
}
