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
    <div style="display: grid; gap: 12px; max-width: 320px">
      <dz-card size="sm">
        <dz-card-header>
          <dz-card-title>Ingest pipeline</dz-card-title>
          <dz-card-description>Waiting on: which queue, Kafka or SQS?</dz-card-description>
          <dz-card-action>Waiting</dz-card-action>
        </dz-card-header>
        <dz-card-content>Read 3 config files and asked which queue to use.</dz-card-content>
        <dz-card-footer>4m ago</dz-card-footer>
      </dz-card>
      <dz-card size="sm">
        <dz-card-header>
          <dz-card-title>Usage page</dz-card-title>
          <dz-card-description
            >Shipped to Northwind and is watching the error rate.</dz-card-description
          >
        </dz-card-header>
        <dz-card-footer>1m ago</dz-card-footer>
      </dz-card>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
