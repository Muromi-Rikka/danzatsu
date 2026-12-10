import { ChangeDetectionStrategy, Component } from "@angular/core";
import { DatePicker } from "@danzatsu/agent-ui-angular/date-picker";

@Component({
  selector: "dz-example",
  imports: [DatePicker],
  template: `
    <dz-date-picker
      mode="range"
      [defaultValue]="range"
      defaultMonth="2026-10"
      today="2026-10-16"
      ariaLabel="Run range"
    ></dz-date-picker>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly range: [string, string] = ["2026-10-05", "2026-10-12"];
}
