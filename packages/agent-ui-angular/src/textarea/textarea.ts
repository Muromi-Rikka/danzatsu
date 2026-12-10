import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import { Textarea as UiTextarea } from "@ui-sdk/angular/textarea";
import type {
  TextareaOptions,
  TextareaSubmit,
  TextareaValueChange,
} from "@ui-sdk/angular/textarea";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/textarea/textarea.css";

export interface TextareaProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  value?: string;
  defaultValue?: string;
  autoResize?: boolean;
  submitShortcut?: TextareaOptions["submitShortcut"];
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  controller?: TextareaOptions["controller"];
  debug?: boolean;
  placeholder?: string;
  rows?: number;
  id?: string;
  name?: string;
  autocomplete?: string;
  ariaLabel?: string;
  ariaInvalid?: boolean | string;
  style?: CssStyle;
  onValueChange?: (value: string) => void;
  onBeforeValueChange?: (change: TextareaValueChange) => void;
  onSubmit?: (value: TextareaSubmit) => void;
}

/**
 * shadcn-shaped multi-line field on the ui-sdk textarea behavior: controlled
 * values, change reasons and Field wiring come from `@ui-sdk/angular`.
 */
@Component({
  selector: "dz-textarea",
  imports: [UiTextarea],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <textarea
      uiTextarea
      [attr.class]="rootClass()"
      [attr.id]="id() ?? null"
      [attr.name]="name() ?? null"
      [attr.autocomplete]="autocomplete() ?? null"
      [attr.aria-label]="ariaLabel() ?? null"
      [attr.aria-invalid]="ariaInvalid() ?? null"
      [attr.placeholder]="placeholder() ?? null"
      [attr.rows]="rows() ?? null"
      [attr.style]="styleText()"
      [value]="value()"
      [defaultValue]="defaultValue()"
      [autoResize]="autoResize()"
      [submitShortcut]="submitShortcut()"
      [disabled]="disabled()"
      [readOnly]="readOnly()"
      [required]="required()"
      [controller]="controller()"
      [debug]="debug()"
      (valueChange)="onValueChange.emit($event)"
      (beforeValueChange)="onBeforeValueChange.emit($event)"
      (submit)="onSubmit.emit($event)"
    ></textarea>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Textarea {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly autoResize = input<boolean>();
  readonly submitShortcut = input<TextareaOptions["submitShortcut"]>();
  readonly disabled = input<boolean>();
  readonly readOnly = input<boolean>();
  readonly required = input<boolean>();
  readonly controller = input<TextareaOptions["controller"]>();
  readonly debug = input<boolean>();
  readonly placeholder = input<string>();
  readonly rows = input<number>();
  readonly id = input<string>();
  readonly name = input<string>();
  readonly autocomplete = input<string>();
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });
  readonly ariaInvalid = input<boolean | string>(undefined, { alias: "aria-invalid" });
  readonly style = input<CssStyle>({});
  readonly onValueChange = output<string>();
  readonly onBeforeValueChange = output<TextareaValueChange>();
  readonly onSubmit = output<TextareaSubmit>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-textarea", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}
