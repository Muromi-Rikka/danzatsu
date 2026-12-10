import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { Label as UiLabel } from "@ui-sdk/angular/label";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/label/label.css";

export interface LabelProps {
  for?: string;
  id?: string;
  debug?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-label",
  imports: [UiLabel],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <label
      uiLabel
      [attr.class]="rootClass()"
      [attr.for]="forInput() ?? null"
      [attr.id]="id() ?? null"
      [attr.aria-disabled]="ariaDisabled() ?? null"
      [debug]="debug()"
    >
      <ng-content />
    </label>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Label {
  readonly forInput = input<string>(undefined, { alias: "for" });
  readonly id = input<string>();
  readonly debug = input<boolean>();
  readonly ariaDisabled = input<boolean | string>(undefined, { alias: "aria-disabled" });
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-label", this.className()),
  );
}
