import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  InjectionToken,
  computed,
  inject,
  input,
  output,
} from "@angular/core";
import {
  OTPInput as UiOTPInput,
  OTPInputGroup as UiOTPInputGroup,
  OTPInputSeparator as UiOTPInputSeparator,
  OTPInputSlot as UiOTPInputSlot,
} from "@ui-sdk/angular/otp-input";
import type { OTPInputOptions, OTPInputPattern } from "@ui-sdk/angular/otp-input";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/input-otp/input-otp.css";

export interface InputOTPProps {
  value?: string;
  defaultValue?: string;
  maxLength?: number;
  pattern?: OTPInputPattern;
  inputMode?: OTPInputOptions["inputMode"];
  textAlign?: "start" | "center" | "end";
  autoComplete?: string;
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  form?: string;
  id?: string;
  ariaLabel?: string;
  ariaLabelledby?: string;
  ariaDescribedby?: string;
  className?: string;
  unstyled?: boolean;
}

interface OtpHolder {
  root?: UiOTPInput;
}

const OTP_HOLDER = new InjectionToken<OtpHolder>("DZ_OTP_HOLDER");

/** Registers the ui-sdk root that sits on the element it is placed on. */
@Directive({ selector: "[dzOtpLink]" })
class OtpLink {
  constructor() {
    inject(OTP_HOLDER).root = inject(UiOTPInput);
  }
}

/**
 * The projected slots inject the ui-sdk root, which lives inside the
 * component template, so the host provides a proxy that reads the real
 * handle once the root has rendered.
 */
function otpProxy(holder: OtpHolder): UiOTPInput {
  const lazyHandle = {
    get instance(): unknown {
      return holder.root?.handle.instance;
    },
    get api(): unknown {
      return holder.root?.handle.api;
    },
  };
  return {
    get handle() {
      return holder.root?.handle ?? lazyHandle;
    },
    get moved() {
      return holder.root?.moved;
    },
    get named() {
      return holder.root?.named;
    },
  } as unknown as UiOTPInput;
}

@Component({
  selector: "dz-input-otp",
  imports: [UiOTPInput, OtpLink],
  providers: [
    { provide: OTP_HOLDER, useFactory: () => ({}) },
    { provide: UiOTPInput, useFactory: () => otpProxy(inject(OTP_HOLDER)) },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiOTPInput
      dzOtpLink
      [attr.class]="rootClass()"
      [attr.id]="id() ?? null"
      [value]="value()"
      [defaultValue]="defaultValue()"
      [maxLength]="maxLength()"
      [pattern]="pattern()"
      [inputMode]="inputMode()"
      [textAlign]="textAlign()"
      [autoComplete]="autoComplete()"
      [disabled]="disabled()"
      [readOnly]="readOnly()"
      [required]="required()"
      [name]="name()"
      [form]="form()"
      [aria-label]="ariaLabel()"
      [aria-labelledby]="ariaLabelledby()"
      [aria-describedby]="ariaDescribedby()"
      (valueChange)="onValueChange.emit($event)"
      (beforeValueChange)="onBeforeValueChange.emit($event)"
      (valueCommit)="onValueCommit.emit($event)"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InputOTP {
  readonly value = input<string>();
  readonly defaultValue = input<string>();
  readonly maxLength = input<number>();
  readonly pattern = input<OTPInputPattern>();
  readonly inputMode = input<OTPInputOptions["inputMode"]>();
  readonly textAlign = input<"start" | "center" | "end">();
  readonly autoComplete = input<string>();
  readonly disabled = input<boolean>();
  readonly readOnly = input<boolean>();
  readonly required = input<boolean>();
  readonly name = input<string>();
  readonly form = input<string>();
  readonly id = input<string>();
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });
  readonly ariaLabelledby = input<string>(undefined, { alias: "aria-labelledby" });
  readonly ariaDescribedby = input<string>(undefined, { alias: "aria-describedby" });
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onValueChange = output<string>();
  readonly onBeforeValueChange = output<unknown>();
  readonly onValueCommit = output<unknown>();
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-input-otp", this.className()),
  );
}

export interface InputOTPGroupProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-input-otp-group",
  imports: [UiOTPInputGroup],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiOTPInputGroup [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InputOTPGroup {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-input-otp__group", this.className()),
  );
}

export interface InputOTPSlotProps {
  index: number;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-input-otp-slot",
  hostDirectives: [{ directive: UiOTPInputSlot, inputs: ["index"] }],
  host: { "[class]": "rootClass()" },
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InputOTPSlot {
  readonly index = input.required<number>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-input-otp__slot", this.className()),
  );
}

export interface InputOTPSeparatorProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-input-otp-separator",
  imports: [UiOTPInputSeparator],
  styles: [":where(:host) { display: contents; }"],
  template: `<div uiOTPInputSeparator role="separator" [attr.class]="rootClass()">
    <ng-content />
  </div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InputOTPSeparator {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-input-otp__separator", this.className()),
  );
}
