import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Calendar } from "@danzatsu/agent-ui-angular/calendar";

@Component({
  selector: "dz-page",
  imports: [Calendar],
  template: `
    <div style="display: grid; gap: 12px">
      <dz-calendar
        mode="range"
        [defaultValue]="range"
        defaultMonth="2026-10"
        today="2026-10-16"
        aria-label="Run range"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly range = ["2026-10-05", "2026-10-12"];
}
