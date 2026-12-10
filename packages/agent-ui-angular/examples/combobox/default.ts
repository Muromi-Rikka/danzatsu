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
    <dz-combobox>
      <dz-combobox-input aria-label="Country" placeholder="Search countries"></dz-combobox-input>
      <dz-combobox-content>
        <dz-combobox-list>
          <dz-combobox-item value="se">Sweden</dz-combobox-item>
          <dz-combobox-item value="ch">Switzerland</dz-combobox-item>
          <dz-combobox-item value="jp">Japan</dz-combobox-item>
        </dz-combobox-list>
      </dz-combobox-content>
    </dz-combobox>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
