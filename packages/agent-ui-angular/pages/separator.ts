import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Separator } from "@danzatsu/agent-ui-angular/separator";

@Component({
  selector: "dz-page",
  imports: [Separator],
  template: `
    <div style="display: grid; gap: 14px; width: 100%; max-width: 480px">
      <span style="font-size: 15px; font-weight: 600">Run 482</span>
      <dz-separator />
      <span style="font-size: 14px">Reading 12 changed files in the billing webhook.</span>
      <dz-separator />
      <span style="font-size: 14px">Ran the test suite – 214 passed, 0 failed.</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
