import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldTitle,
} from "@danzatsu/agent-ui-angular/field";

@Component({
  selector: "dz-example",
  imports: [Field, FieldContent, FieldDescription, FieldError, FieldLabel, FieldTitle],
  template: `
    <div style="display: grid; gap: 20px; width: 320px">
      <dz-field [invalid]="true">
        <dz-field-label>Repo path</dz-field-label>
        <input
          id="repo-path"
          value="/northwind/api"
          style="height: 36px; padding: 0 12px; border: 1px solid #e5e5e5; border-radius: 8px; font-size: 14px"
        />
        <dz-field-error [match]="true">That path has no package.json.</dz-field-error>
      </dz-field>
      <dz-field orientation="horizontal">
        <dz-field-content>
          <dz-field-title>Retry on timeout</dz-field-title>
          <dz-field-description>Runs restart once before the agent gives up.</dz-field-description>
        </dz-field-content>
        <input type="checkbox" checked aria-label="Retry on timeout" />
      </dz-field>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
