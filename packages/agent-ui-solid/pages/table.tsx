import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@danzatsu/agent-ui-solid/table";

const ROWS = [
  ["Migrate users table", "Claude Opus 5.5", "48,210 rows", "6m 48s"],
  ["Clean up CRM contacts", "Llama 5 8B", "1,312 rows", "2m 41s"],
  ["Review PR #482", "DeepSeek V4", "12 files", "3m 12s"],
  ["Weekly metrics digest", "Llama 5 8B", "3 dashboards", "4m 12s"],
  ["Release notes v2.4", "DeepSeek V4", "23 pull requests", "1m 18s"],
];

export default function Page() {
  return (
    <div style={{ width: "100%", "max-width": "560px" }}>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Task</TableHead>
            <TableHead>Agent</TableHead>
            <TableHead>Work done</TableHead>
            <TableHead>Duration</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROWS.map(([task, agent, work, duration]) => (
            <TableRow>
              <TableCell>{task}</TableCell>
              <TableCell>{agent}</TableCell>
              <TableCell>{work}</TableCell>
              <TableCell>{duration}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
