import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Button } from "@danzatsu/agent-ui-angular/button";

@Component({
  selector: "dz-example",
  imports: [Button],
  template: `
    <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap">
      <dz-button size="xs">Extra small</dz-button>
      <dz-button size="sm">Small</dz-button>
      <dz-button size="lg">Large</dz-button>
      <dz-button variant="destructive">Delete run</dz-button>
      <dz-button variant="secondary" [disabled]="true">Disabled</dz-button>
      <dz-button variant="outline" size="icon" ariaLabel="Add a run">+</dz-button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
