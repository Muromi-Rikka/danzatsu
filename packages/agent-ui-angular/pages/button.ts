import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Button } from "@danzatsu/agent-ui-angular/button";

@Component({
  selector: "dz-page",
  imports: [Button],
  template: `
    <div style="display: grid; gap: 20px">
      <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap">
        <dz-button>Run the task</dz-button>
        <dz-button variant="secondary">Queue</dz-button>
        <dz-button variant="outline">Review changes</dz-button>
        <dz-button variant="ghost">Cancel</dz-button>
        <dz-button variant="link">Open the log</dz-button>
        <dz-button variant="destructive">Delete run</dz-button>
      </div>
      <div style="display: flex; gap: 12px; align-items: center; flex-wrap: wrap">
        <dz-button size="xs">Extra small</dz-button>
        <dz-button size="sm">Small</dz-button>
        <dz-button>Default</dz-button>
        <dz-button size="lg">Large</dz-button>
        <dz-button size="icon" ariaLabel="Add a run">+</dz-button>
        <dz-button size="icon-sm" variant="outline" ariaLabel="Settings">⚙</dz-button>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
