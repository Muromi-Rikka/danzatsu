import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@danzatsu/agent-ui-angular/select";

@Component({
  selector: "dz-page",
  imports: [Select, SelectTrigger, SelectValue, SelectContent, SelectItem],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 320px">
      <div style="display: grid; gap: 6px">
        <span style="font-size: 13px; color: var(--dz-muted, rgba(0, 0, 0, 0.45))">Model</span>
        <dz-select defaultValue="sonnet">
          <dz-select-trigger aria-label="Model"><dz-select-value /></dz-select-trigger>
          <dz-select-content>
            @for (model of models; track model.value) {
              <dz-select-item [value]="model.value">{{ model.label }}</dz-select-item>
            }
          </dz-select-content>
        </dz-select>
      </div>
      <div style="display: grid; gap: 6px">
        <span style="font-size: 13px; color: var(--dz-muted, rgba(0, 0, 0, 0.45))">Effort</span>
        <dz-select defaultValue="high">
          <dz-select-trigger size="sm" aria-label="Effort"><dz-select-value /></dz-select-trigger>
          <dz-select-content>
            @for (effort of efforts; track effort.value) {
              <dz-select-item [value]="effort.value">{{ effort.label }}</dz-select-item>
            }
          </dz-select-content>
        </dz-select>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly models = [
    { value: "sonnet", label: "Claude Sonnet" },
    { value: "opus", label: "Claude Opus" },
    { value: "haiku", label: "Claude Haiku" },
  ];
  protected readonly efforts = [
    { value: "low", label: "Low" },
    { value: "medium", label: "Medium" },
    { value: "high", label: "High" },
  ];
}
