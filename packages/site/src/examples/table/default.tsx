import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@danzatsu/agent-ui/table";

const ROWS = [
  ["Migrate users table", "Claude Opus 5.5", "Waiting"],
  ["Clean up CRM contacts", "Llama 5 8B", "Failed"],
  ["Review PR #482", "DeepSeek V4", "Running"],
  ["Weekly metrics digest", "Llama 5 8B", "Done"],
];

export default function Example() {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Task</TableHead>
          <TableHead>Agent</TableHead>
          <TableHead>Status</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {ROWS.map(([task, agent, status]) => (
          <TableRow key={task}>
            <TableCell>{task}</TableCell>
            <TableCell>{agent}</TableCell>
            <TableCell>{status}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
