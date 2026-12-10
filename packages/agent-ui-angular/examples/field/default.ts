import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Field, FieldDescription, FieldLabel } from "@danzatsu/agent-ui-angular/field";

@Component({
  selector: "dz-example",
  imports: [Field, FieldDescription, FieldLabel],
  template: `
    <dz-field style="width: 320px">
      <dz-field-label>Work email</dz-field-label>
      <input
        id="work-email"
        type="email"
        value="ada@northwind.dev"
        style="height: 36px; padding: 0 12px; border: 1px solid #e5e5e5; border-radius: 8px; font-size: 14px"
      />
      <dz-field-description>Run summaries and approval requests go here.</dz-field-description>
    </dz-field>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
