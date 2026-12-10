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
    <dz-select defaultValue="haiku" [items]="models">
      <dz-select-trigger size="sm" aria-label="Model"><dz-select-value /></dz-select-trigger>
      <dz-select-content>
        @for (model of models; track model.value) {
          <dz-select-item [value]="model.value">{{ model.label }}</dz-select-item>
        }
      </dz-select-content>
    </dz-select>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly models = [
    { value: "sonnet", label: "Claude Sonnet" },
    { value: "opus", label: "Claude Opus" },
    { value: "haiku", label: "Claude Haiku" },
  ];
}
