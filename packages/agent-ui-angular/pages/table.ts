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
  selector: "dz-page",
  imports: [Table, TableHeader, TableRow, TableHead, TableBody, TableCell],
  template: `
    <div style="width: 100%; max-width: 560px">
      <dz-table>
        <thead dz-table-header>
          <tr dz-table-row>
            <th dz-table-head>Task</th>
            <th dz-table-head>Agent</th>
            <th dz-table-head>Work done</th>
            <th dz-table-head>Duration</th>
          </tr>
        </thead>
        <tbody dz-table-body>
          @for (row of rows; track row[0]) {
            <tr dz-table-row>
              @for (cell of row; track cell) {
                <td dz-table-cell>{{ cell }}</td>
              }
            </tr>
          }
        </tbody>
      </dz-table>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly rows = [
    ["Migrate users table", "Claude Opus 5.5", "48,210 rows", "6m 48s"],
    ["Clean up CRM contacts", "Llama 5 8B", "1,312 rows", "2m 41s"],
    ["Review PR #482", "DeepSeek V4", "12 files", "3m 12s"],
    ["Weekly metrics digest", "Llama 5 8B", "3 dashboards", "4m 12s"],
    ["Release notes v2.4", "DeepSeek V4", "23 pull requests", "1m 18s"],
  ];
}
