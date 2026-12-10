import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@danzatsu/agent-ui-angular/combobox";

@Component({
  selector: "dz-page",
  imports: [Combobox, ComboboxInput, ComboboxContent, ComboboxList, ComboboxItem],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 320px">
      <div style="display: grid; gap: 6px">
        <span style="font-size: 13px; color: var(--dz-muted, rgba(0, 0, 0, 0.45))"> Assignee </span>
        <dz-combobox defaultValue="ada" [items]="PEOPLE">
          <dz-combobox-input aria-label="Assignee" placeholder="Search people"></dz-combobox-input>
          <dz-combobox-content>
            <dz-combobox-list>
              @for (person of PEOPLE; track person.value) {
                <dz-combobox-item [value]="person.value">{{ person.label }}</dz-combobox-item>
              }
            </dz-combobox-list>
          </dz-combobox-content>
        </dz-combobox>
      </div>
      <div style="display: grid; gap: 6px">
        <span style="font-size: 13px; color: var(--dz-muted, rgba(0, 0, 0, 0.45))"> Reviewer </span>
        <dz-combobox>
          <dz-combobox-input
            aria-label="Reviewer"
            placeholder="Search reviewers"
          ></dz-combobox-input>
          <dz-combobox-content>
            <dz-combobox-list>
              <dz-combobox-item value="grace">Grace Hopper</dz-combobox-item>
              <dz-combobox-item value="alan">Alan Turing</dz-combobox-item>
            </dz-combobox-list>
          </dz-combobox-content>
        </dz-combobox>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly PEOPLE = [
    { value: "ada", label: "Ada Lovelace" },
    { value: "grace", label: "Grace Hopper" },
    { value: "alan", label: "Alan Turing" },
  ];
}
