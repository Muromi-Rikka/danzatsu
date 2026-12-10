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
  selector: "dz-example",
  imports: [Card, CardHeader, CardTitle, CardDescription, CardAction, CardContent, CardFooter],
  template: `
    <dz-card [style]="{ 'max-width': '360px' }">
      <dz-card-header>
        <dz-card-title>Billing sync</dz-card-title>
        <dz-card-description>Rate limit on Stripe after 1,284 invoices.</dz-card-description>
        <dz-card-action>Failed</dz-card-action>
      </dz-card-header>
      <dz-card-content>
        Invoices 1,001–1,284 synced. The remaining 96 stopped when the API returned 429.
      </dz-card-content>
      <dz-card-footer>Retried 2 times · 3m ago</dz-card-footer>
    </dz-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
