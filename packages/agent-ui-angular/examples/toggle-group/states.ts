import { ChangeDetectionStrategy, Component } from "@angular/core";
import { ToggleGroup, ToggleGroupItem } from "@danzatsu/agent-ui-angular/toggle-group";

@Component({
  selector: "dz-example",
  imports: [ToggleGroup, ToggleGroupItem],
  template: `
    <dz-toggle-group
      [multiple]="true"
      variant="outline"
      size="sm"
      [defaultValue]="['bold', 'italic']"
      aria-label="Text formatting"
    >
      <dz-toggle-group-item value="bold">Bold</dz-toggle-group-item>
      <dz-toggle-group-item value="italic">Italic</dz-toggle-group-item>
      <dz-toggle-group-item value="underline">Underline</dz-toggle-group-item>
    </dz-toggle-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
