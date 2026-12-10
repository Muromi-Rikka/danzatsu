import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@danzatsu/agent-ui-angular/select";

@Component({
  selector: "dz-example",
  imports: [Select, SelectTrigger, SelectValue, SelectContent, SelectItem],
  template: `
    <dz-select>
      <dz-select-trigger aria-label="Model"
        ><dz-select-value placeholder="Pick a model"
      /></dz-select-trigger>
      <dz-select-content>
        <dz-select-item value="sonnet">Claude Sonnet</dz-select-item>
        <dz-select-item value="opus">Claude Opus</dz-select-item>
        <dz-select-item value="haiku">Claude Haiku</dz-select-item>
      </dz-select-content>
    </dz-select>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
