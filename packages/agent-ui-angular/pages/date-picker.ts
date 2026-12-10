import { ChangeDetectionStrategy, Component } from "@angular/core";
import { DatePicker } from "@danzatsu/agent-ui-angular/date-picker";

@Component({
  selector: "dz-page",
  imports: [DatePicker],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 300px">
      <div style="display: grid; gap: 6px">
        <span style="font-size: 13px; color: var(--dz-muted, rgba(0, 0, 0, 0.45))"> Run date </span>
        <dz-date-picker
          mode="single"
          defaultValue="2026-10-16"
          defaultMonth="2026-10"
          today="2026-10-16"
          ariaLabel="Run date"
        ></dz-date-picker>
      </div>
      <div style="display: grid; gap: 6px">
        <span style="font-size: 13px; color: var(--dz-muted, rgba(0, 0, 0, 0.45))">
          Run range
        </span>
        <dz-date-picker
          mode="range"
          [defaultValue]="range"
          defaultMonth="2026-10"
          today="2026-10-16"
          ariaLabel="Run range"
        ></dz-date-picker>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  readonly range: [string, string] = ["2026-10-05", "2026-10-12"];
}
