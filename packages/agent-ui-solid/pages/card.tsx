import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@danzatsu/agent-ui-solid/card";

export default function Page() {
  return (
    <Card style={{ width: "100%", "max-width": "420px" }}>
      <CardHeader>
        <CardTitle>Migrate users table</CardTitle>
        <CardDescription>
          Split users into accounts and profiles on Postgres 17. The dry run on staging passed.
        </CardDescription>
        <CardAction>Waiting</CardAction>
      </CardHeader>
      <CardContent>
        Read the schema and 14 migrations, wrote 0042_split_users, then ran it on staging without
        errors.
      </CardContent>
      <CardFooter>Claude Opus 5.5 · 6m 12s</CardFooter>
    </Card>
  );
}
