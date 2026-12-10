import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@danzatsu/agent-ui-angular/card";

@Component({
  selector: "dz-page",
  imports: [Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter],
  template: `
    <dz-card [style]="{ width: '100%', 'max-width': '420px' }">
      <dz-card-header>
        <dz-card-title>Migrate users table</dz-card-title>
        <dz-card-description>
          Split users into accounts and profiles on Postgres 17. The dry run on staging passed.
        </dz-card-description>
        <dz-card-action>Waiting</dz-card-action>
      </dz-card-header>
      <dz-card-content>
        Read the schema and 14 migrations, wrote 0042_split_users, then ran it on staging without
        errors.
      </dz-card-content>
      <dz-card-footer>Claude Opus 5.5 · 6m 12s</dz-card-footer>
    </dz-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
