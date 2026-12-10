import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@danzatsu/agent-ui-solid/card";

export default function Example() {
  return (
    <div style={{ display: "grid", gap: "12px", "max-width": "320px" }}>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Ingest pipeline</CardTitle>
          <CardDescription>Waiting on: which queue, Kafka or SQS?</CardDescription>
          <CardAction>Waiting</CardAction>
        </CardHeader>
        <CardContent>Read 3 config files and asked which queue to use.</CardContent>
        <CardFooter>4m ago</CardFooter>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Usage page</CardTitle>
          <CardDescription>Shipped to Northwind and is watching the error rate.</CardDescription>
        </CardHeader>
        <CardFooter>1m ago</CardFooter>
      </Card>
    </div>
  );
}
