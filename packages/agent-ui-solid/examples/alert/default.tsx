import { Alert, AlertDescription, AlertTitle } from "@danzatsu/agent-ui-solid/alert";

export default function Example() {
  return (
    <Alert style={{ "max-width": "400px" }}>
      <AlertTitle>Approval needed</AlertTitle>
      <AlertDescription>
        This run wants to deploy to production. Nothing changes until you approve it.
      </AlertDescription>
    </Alert>
  );
}
