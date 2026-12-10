import { ChangeDetectionStrategy, Component } from "@angular/core";
import { DatePicker } from "@danzatsu/agent-ui-angular/date-picker";

@Component({
  selector: "dz-example",
  imports: [DatePicker],
  template: `
    <dz-date-picker
      mode="single"
      defaultValue="2026-10-16"
      defaultMonth="2026-10"
      today="2026-10-16"
      ariaLabel="Run date"
    ></dz-date-picker>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
