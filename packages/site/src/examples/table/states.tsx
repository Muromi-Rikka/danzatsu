import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@danzatsu/agent-ui/table";

const ROWS = [
  ["Migrate users table", "48,210 rows", "6m 48s"],
  ["Clean up CRM contacts", "1,312 rows", "2m 41s"],
  ["Review PR #482", "12 files", "3m 12s"],
  ["Weekly metrics digest", "3 dashboards", "4m 12s"],
];

export default function Example() {
  return (
    <Table>
      <TableCaption>Runs from the last hour</TableCaption>
      <TableHeader>
        <TableRow>
          <TableHead>Task</TableHead>
          <TableHead>Work done</TableHead>
          <TableHead>Duration</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow data-state="selected">
          <TableCell>Migrate users table</TableCell>
          <TableCell>48,210 rows</TableCell>
          <TableCell>6m 48s</TableCell>
        </TableRow>
        {ROWS.slice(1).map(([task, work, duration]) => (
          <TableRow key={task}>
            <TableCell>{task}</TableCell>
            <TableCell>{work}</TableCell>
            <TableCell>{duration}</TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter>
        <TableRow>
          <TableCell>4 runs</TableCell>
          <TableCell>49,534 rows</TableCell>
          <TableCell>16m 53s</TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}
