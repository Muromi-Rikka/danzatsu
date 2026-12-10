import { Alert, AlertDescription, AlertTitle } from "@danzatsu/agent-ui/alert";

export default function Example() {
  return (
    <Alert style={{ maxWidth: 400 }}>
      <AlertTitle>Approval needed</AlertTitle>
      <AlertDescription>
        This run wants to deploy to production. Nothing changes until you approve it.
      </AlertDescription>
    </Alert>
  );
}
