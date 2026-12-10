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
    <Card style={{ "max-width": "360px" }}>
      <CardHeader>
        <CardTitle>Billing sync</CardTitle>
        <CardDescription>Rate limit on Stripe after 1,284 invoices.</CardDescription>
        <CardAction>Failed</CardAction>
      </CardHeader>
      <CardContent>
        Invoices 1,001–1,284 synced. The remaining 96 stopped when the API returned 429.
      </CardContent>
      <CardFooter>Retried 2 times · 3m ago</CardFooter>
    </Card>
  );
}
