import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from "@angular/core";
import {
  Field as UiField,
  FieldDescription as UiFieldDescription,
  FieldError as UiFieldError,
  FieldGroup as UiFieldGroup,
  FieldLabel as UiFieldLabel,
  FieldLegend as UiFieldLegend,
  FieldSet as UiFieldSet,
} from "@ui-sdk/angular/field";
import type { FieldErrorProps as UiFieldErrorProps } from "@ui-sdk/angular/field";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/field/field.css";

export type FieldOrientation = "vertical" | "horizontal";
export type FieldLegendVariant = "legend" | "label";

export interface FieldProps {
  name?: string;
  disabled?: boolean;
  invalid?: boolean;
  debug?: boolean;
  orientation?: FieldOrientation;
  className?: string;
  unstyled?: boolean;
}

export interface FieldLabelProps {
  for?: string;
  className?: string;
  unstyled?: boolean;
}

export interface FieldDescriptionProps {
  className?: string;
  unstyled?: boolean;
}

export interface FieldErrorProps {
  match?: boolean | string;
  className?: string;
  unstyled?: boolean;
}

export interface FieldGroupProps {
  orientation?: FieldOrientation;
  className?: string;
  unstyled?: boolean;
}

export interface FieldLegendProps {
  variant?: FieldLegendVariant;
  className?: string;
  unstyled?: boolean;
}

export interface FieldSetProps {
  disabled?: boolean;
  debug?: boolean;
  className?: string;
  unstyled?: boolean;
}

export interface FieldContentProps {
  className?: string;
  unstyled?: boolean;
}

export interface FieldTitleProps {
  className?: string;
  unstyled?: boolean;
}

export interface FieldSeparatorProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-field",
  hostDirectives: [
    {
      directive: UiField,
      inputs: ["name", "disabled", "invalid", "debug"],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()" [attr.data-orientation]="orientationAttr()">
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Field {
  readonly name = input<string>();
  readonly disabled = input<boolean>();
  readonly invalid = input<boolean>();
  readonly debug = input<boolean>();
  readonly orientation = input<FieldOrientation>("vertical");
  readonly className = input("");
  readonly unstyled = input(false);

  protected readonly orientationAttr = computed(() =>
    this.unstyled() ? null : this.orientation(),
  );
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-field", this.className()),
  );

  constructor() {
    const host = inject(ElementRef).nativeElement as HTMLElement;
    // The host is `display: contents`, so a caller's inline `style` — a width,
    // for one — has no box to land on: the inner field element carries it.
    afterNextRender(() => {
      const root = host.firstElementChild as HTMLElement | null;
      if (root && host.style.cssText) root.style.cssText = host.style.cssText;
    });
  }
}

@Component({
  selector: "dz-field-label",
  imports: [UiFieldLabel],
  styles: [":where(:host) { display: contents; }"],
  template: `<label uiFieldLabel [attr.class]="rootClass()" [attr.for]="forInput()"
    ><ng-content
  /></label>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldLabel {
  readonly forInput = input<string>(undefined, { alias: "for" });
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-field__label", this.className()),
  );
}

@Component({
  selector: "dz-field-description",
  imports: [UiFieldDescription],
  styles: [":where(:host) { display: contents; }"],
  template: `<p uiFieldDescription [attr.class]="rootClass()"><ng-content /></p>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldDescription {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-field__description", this.className()),
  );
}

@Component({
  selector: "dz-field-error",
  imports: [UiFieldError],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiFieldError [attr.class]="rootClass()" [match]="match()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldError {
  readonly match = input<UiFieldErrorProps["match"]>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-field__error", this.className()),
  );
}

@Component({
  selector: "dz-field-group",
  imports: [UiFieldGroup],
  styles: [":where(:host) { display: contents; }"],
  template: `<div
    uiFieldGroup
    [attr.class]="rootClass()"
    [attr.data-orientation]="orientationAttr()"
  >
    <ng-content />
  </div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldGroup {
  readonly orientation = input<FieldOrientation>("vertical");
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly orientationAttr = computed(() =>
    this.unstyled() ? null : this.orientation(),
  );
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-field__group", this.className()),
  );
}

@Component({
  selector: "dz-field-legend",
  imports: [UiFieldLegend],
  styles: [":where(:host) { display: contents; }"],
  template: `<legend uiFieldLegend [attr.class]="rootClass()" [attr.data-variant]="variantAttr()">
    <ng-content />
  </legend>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldLegend {
  readonly variant = input<FieldLegendVariant>("legend");
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly variantAttr = computed(() => (this.unstyled() ? null : this.variant()));
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-field__legend", this.className()),
  );
}

@Component({
  selector: "dz-field-set",
  hostDirectives: [{ directive: UiFieldSet, inputs: ["disabled", "debug"] }],
  styles: [":where(:host) { display: contents; }"],
  template: `<fieldset
    [attr.class]="rootClass()"
    [disabled]="disabled() ?? false"
    [attr.data-disabled]="disabledAttr()"
  >
    <ng-content />
  </fieldset>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldSet {
  readonly disabled = input<boolean>();
  readonly debug = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly disabledAttr = computed(() => (this.disabled() ? "true" : null));
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-field__set", this.className()),
  );
}

@Component({
  selector: "dz-field-content",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldContent {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-field__content", this.className()),
  );
}

@Component({
  selector: "dz-field-title",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldTitle {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-field__title", this.className()),
  );
}

@Component({
  selector: "dz-field-separator",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()" [attr.data-content]="hasContent() ? 'true' : 'false'">
      @if (!unstyled()) {
        <div class="ui-field__separator-line" aria-hidden="true"></div>
      }
      @if (hasContent() !== false) {
        <span [attr.class]="contentClass()"><ng-content /></span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldSeparator {
  readonly className = input("");
  readonly unstyled = input(false);
  /** `null` until measured: the span stays in the DOM so the projection can be probed. */
  protected readonly hasContent = signal<boolean | null>(null);
  protected readonly contentClass = computed(() =>
    this.unstyled() ? null : cn("ui-field__separator-content"),
  );
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-field__separator", this.className()),
  );

  constructor() {
    const host = inject(ElementRef).nativeElement as HTMLElement;
    afterNextRender(() => {
      const span = host.querySelector("span");
      this.hasContent.set(!!span && (!!span.textContent?.trim() || span.children.length > 0));
    });
  }
}
