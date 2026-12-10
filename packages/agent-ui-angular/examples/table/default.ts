import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@danzatsu/agent-ui-angular/table";

@Component({
  selector: "dz-example",
  imports: [Table, TableHeader, TableRow, TableHead, TableBody, TableCell],
  template: `
    <dz-table>
      <thead dz-table-header>
        <tr dz-table-row>
          <th dz-table-head>Task</th>
          <th dz-table-head>Agent</th>
          <th dz-table-head>Status</th>
        </tr>
      </thead>
      <tbody dz-table-body>
        @for (row of rows; track row[0]) {
          <tr dz-table-row>
            <td dz-table-cell>{{ row[0] }}</td>
            <td dz-table-cell>{{ row[1] }}</td>
            <td dz-table-cell>{{ row[2] }}</td>
          </tr>
        }
      </tbody>
    </dz-table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly rows = [
    ["Migrate users table", "Claude Opus 5.5", "Waiting"],
    ["Clean up CRM contacts", "Llama 5 8B", "Failed"],
    ["Review PR #482", "DeepSeek V4", "Running"],
    ["Weekly metrics digest", "Llama 5 8B", "Done"],
  ];
}
