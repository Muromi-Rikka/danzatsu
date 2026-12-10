import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from "@danzatsu/agent-ui-angular/hover-card";

@Component({
  selector: "dz-example",
  imports: [HoverCard, HoverCardTrigger, HoverCardContent],
  template: `
    <dz-hover-card>
      <dz-hover-card-trigger>@sam</dz-hover-card-trigger>
      <dz-hover-card-content side="left" align="end">
        <strong>Sam Ito</strong>
        <p style="margin: 4px 0 0; opacity: 0.7">
          Maintains the checkout agent and its handoff rules.
        </p>
      </dz-hover-card-content>
    </dz-hover-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
