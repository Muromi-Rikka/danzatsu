import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Badge } from "@danzatsu/agent-ui-angular/badge";

@Component({
  selector: "dz-example",
  imports: [Badge],
  template: `
    <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 8px">
      <dz-badge>Default</dz-badge>
      <dz-badge variant="secondary">Secondary</dz-badge>
      <dz-badge variant="destructive">Failed</dz-badge>
      <dz-badge variant="outline">Outline</dz-badge>
      <dz-badge variant="ghost">Ghost</dz-badge>
      <dz-badge variant="link">Link</dz-badge>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
