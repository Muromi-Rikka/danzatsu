import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@danzatsu/agent-ui-angular/table";

@Component({
  selector: "dz-example",
  imports: [
    Table,
    TableCaption,
    TableHeader,
    TableRow,
    TableHead,
    TableBody,
    TableCell,
    TableFooter,
  ],
  template: `
    <dz-table>
      <caption dz-table-caption>
        Runs from the last hour
      </caption>
      <thead dz-table-header>
        <tr dz-table-row>
          <th dz-table-head>Task</th>
          <th dz-table-head>Work done</th>
          <th dz-table-head>Duration</th>
        </tr>
      </thead>
      <tbody dz-table-body>
        <tr dz-table-row data-state="selected">
          <td dz-table-cell>{{ rows[0][0] }}</td>
          <td dz-table-cell>{{ rows[0][1] }}</td>
          <td dz-table-cell>{{ rows[0][2] }}</td>
        </tr>
        @for (row of rows.slice(1); track row[0]) {
          <tr dz-table-row>
            <td dz-table-cell>{{ row[0] }}</td>
            <td dz-table-cell>{{ row[1] }}</td>
            <td dz-table-cell>{{ row[2] }}</td>
          </tr>
        }
      </tbody>
      <tfoot dz-table-footer>
        <tr dz-table-row>
          <td dz-table-cell>4 runs</td>
          <td dz-table-cell>49,534 rows</td>
          <td dz-table-cell>16m 53s</td>
        </tr>
      </tfoot>
    </dz-table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly rows = [
    ["Migrate users table", "48,210 rows", "6m 48s"],
    ["Clean up CRM contacts", "1,312 rows", "2m 41s"],
    ["Review PR #482", "12 files", "3m 12s"],
    ["Weekly metrics digest", "3 dashboards", "4m 12s"],
  ];
}
