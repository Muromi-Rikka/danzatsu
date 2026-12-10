import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@danzatsu/agent-ui-angular/field";

@Component({
  selector: "dz-page",
  imports: [FieldGroup, Field, FieldLabel, FieldDescription, FieldContent, FieldTitle],
  template: `
    <dz-field-group style="width: 100%; max-width: 420px">
      <dz-field>
        <dz-field-label>Workspace name</dz-field-label>
        <input
          id="workspace-name"
          value="Northwind"
          style="height: 36px; padding: 0 12px; border: 1px solid #e5e5e5; border-radius: 8px; font-size: 14px"
        />
        <dz-field-description>Shown to everyone who joins this workspace.</dz-field-description>
      </dz-field>
      <dz-field>
        <dz-field-label>Work email</dz-field-label>
        <input
          id="field-work-email"
          type="email"
          value="ada@northwind.dev"
          style="height: 36px; padding: 0 12px; border: 1px solid #e5e5e5; border-radius: 8px; font-size: 14px"
        />
        <dz-field-description>Run summaries and approval requests go here.</dz-field-description>
      </dz-field>
      <dz-field orientation="horizontal">
        <dz-field-content>
          <dz-field-title>Retry on timeout</dz-field-title>
          <dz-field-description>Runs restart once before the agent gives up.</dz-field-description>
        </dz-field-content>
        <input type="checkbox" checked aria-label="Retry on timeout" />
      </dz-field>
    </dz-field-group>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
