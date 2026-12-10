import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import { Input as UiInput } from "@ui-sdk/angular/input";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/input/input.css";

export interface InputProps {
  value?: string;
  defaultValue?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  placeholder?: string;
  type?: string;
  name?: string;
  id?: string;
  autocomplete?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean | string;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-input",
  imports: [UiInput],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <input
      uiInput
      [attr.class]="rootClass()"
      [value]="value()"
      [defaultValue]="defaultValue()"
      [disabled]="disabled()"
      [readOnly]="readOnly()"
      [required]="required()"
      [attr.placeholder]="placeholder() ?? null"
      [attr.type]="type() ?? null"
      [attr.name]="name() ?? null"
      [attr.id]="id() ?? null"
      [attr.autocomplete]="autocomplete() ?? null"
      [attr.aria-label]="ariaLabel() ?? null"
      [attr.aria-invalid]="ariaInvalid() ?? null"
      (valueChange)="onValueChange.emit($event)"
      (beforeValueChange)="onBeforeValueChange.emit($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Input {
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly disabled = input<boolean>();
  readonly readOnly = input<boolean>();
  readonly required = input<boolean>();
  readonly placeholder = input<string>();
  readonly type = input<string>();
  readonly name = input<string>();
  readonly id = input<string>();
  readonly autocomplete = input<string>();
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });
  readonly ariaInvalid = input<boolean | string>(undefined, { alias: "aria-invalid" });
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onValueChange = output<string>();
  readonly onBeforeValueChange = output<unknown>();
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-input", this.className()),
  );
}
