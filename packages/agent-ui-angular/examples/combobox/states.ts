import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Combobox,
  ComboboxContent,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@danzatsu/agent-ui-angular/combobox";

@Component({
  selector: "dz-example",
  imports: [Combobox, ComboboxInput, ComboboxContent, ComboboxList, ComboboxItem],
  template: `
    <dz-combobox defaultValue="ch" [items]="COUNTRIES">
      <dz-combobox-input aria-label="Country" placeholder="Search countries"></dz-combobox-input>
      <dz-combobox-content>
        <dz-combobox-list>
          @for (country of COUNTRIES; track country.value) {
            <dz-combobox-item [value]="country.value">{{ country.label }}</dz-combobox-item>
          }
        </dz-combobox-list>
      </dz-combobox-content>
    </dz-combobox>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly COUNTRIES = [
    { value: "se", label: "Sweden" },
    { value: "ch", label: "Switzerland" },
    { value: "jp", label: "Japan" },
  ];
}
