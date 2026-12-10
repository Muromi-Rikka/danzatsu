import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Calendar } from "@danzatsu/agent-ui-angular/calendar";

@Component({
  selector: "dz-example",
  imports: [Calendar],
  template: `
    <dz-calendar
      mode="single"
      defaultValue="2026-10-16"
      defaultMonth="2026-10"
      today="2026-10-16"
      aria-label="Run date"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
