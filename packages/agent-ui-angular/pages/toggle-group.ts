import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ToggleGroup, ToggleGroupItem } from "@danzatsu/agent-ui-angular/toggle-group";

@Component({
  selector: "dz-page",
  imports: [ToggleGroup, ToggleGroupItem],
  template: `
    <div style="display: grid; gap: 20px; width: 100%; max-width: 420px">
      <div style="display: grid; gap: 8px">
        <div style="font-size: 14px; font-weight: 600">Dock position</div>
        <dz-toggle-group [defaultValue]="['right']" aria-label="Dock position">
          <dz-toggle-group-item value="left">Left</dz-toggle-group-item>
          <dz-toggle-group-item value="center">Center</dz-toggle-group-item>
          <dz-toggle-group-item value="right">Right</dz-toggle-group-item>
        </dz-toggle-group>
      </div>
      <div style="display: grid; gap: 8px">
        <div style="font-size: 14px; font-weight: 600">Text actions</div>
        <dz-toggle-group
          [multiple]="true"
          variant="outline"
          [defaultValue]="['bold']"
          aria-label="Text actions"
        >
          <dz-toggle-group-item value="bold">Bold</dz-toggle-group-item>
          <dz-toggle-group-item value="italic">Italic</dz-toggle-group-item>
          <dz-toggle-group-item value="underline">Underline</dz-toggle-group-item>
        </dz-toggle-group>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
