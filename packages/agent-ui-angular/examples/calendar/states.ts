import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Calendar } from "@danzatsu/agent-ui-angular/calendar";

@Component({
  selector: "dz-example",
  imports: [Calendar],
  template: `
    <dz-calendar
      mode="range"
      [defaultValue]="range"
      defaultMonth="2026-10"
      today="2026-10-16"
      aria-label="Run range"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly range = ["2026-10-05", "2026-10-12"];
}
