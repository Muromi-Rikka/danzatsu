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
      <dz-hover-card-trigger>@mira</dz-hover-card-trigger>
      <dz-hover-card-content>
        <strong>Mira Chen</strong>
        <p style="margin: 4px 0 0; opacity: 0.7">Reviewing agent runs for the platform team.</p>
      </dz-hover-card-content>
    </dz-hover-card>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
