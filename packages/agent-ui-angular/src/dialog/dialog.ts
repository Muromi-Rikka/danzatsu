import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  InjectionToken,
  input,
  output,
  signal,
} from "@angular/core";
import type { Signal, WritableSignal } from "@angular/core";
import {
  Dialog as UiDialog,
  DialogBackdrop as UiDialogBackdrop,
  DialogClose as UiDialogClose,
  DialogContent as UiDialogContent,
  DialogDescription as UiDialogDescription,
  DialogTitle as UiDialogTitle,
  DialogTrigger as UiDialogTrigger,
} from "@ui-sdk/angular/dialog";
import type { DialogContentProps as UiDialogContentProps } from "@ui-sdk/angular/dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/dialog/dialog.css";

const HOST = ":where(:host) { display: contents; }";

export interface DialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  modal?: boolean;
  closeOnOutsidePress?: boolean;
  dismissible?: boolean;
  persistentElements?: (string | Element)[] | (() => Element[]);
  pendingAnnouncement?: string;
  presentation?: "dialog" | "auto" | "sheet";
  controller?: unknown;
  debug?: boolean;
  container?: UiDialogContentProps["container"];
}

@Component({
  selector: "dz-dialog",
  hostDirectives: [
    {
      directive: UiDialog,
      inputs: [
        "open",
        "defaultOpen",
        "modal",
        "closeOnOutsidePress",
        "dismissible",
        "persistentElements",
        "pendingAnnouncement",
        "presentation",
        "controller",
        "debug",
        "container",
      ],
      outputs: [
        "openChange: onOpenChange",
        "beforeOpenChange: onBeforeOpenChange",
        "openChangeComplete: onOpenChangeComplete",
        "payloadChange: onPayloadChange",
        "beforePayloadChange: onBeforePayloadChange",
        "dismissAttempt: onDismissAttempt",
      ],
    },
  ],
  styles: [HOST],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dialog {
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly modal = input<boolean>();
  readonly closeOnOutsidePress = input<boolean>();
  readonly dismissible = input<boolean>();
  readonly persistentElements = input<(string | Element)[] | (() => Element[])>();
  readonly pendingAnnouncement = input<string>();
  readonly presentation = input<"dialog" | "auto" | "sheet">();
  readonly controller = input<any>();
  readonly debug = input<boolean>();
  readonly container = input<UiDialogContentProps["container"]>();
  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<unknown>();
  readonly onOpenChangeComplete = output<boolean>();
  readonly onPayloadChange = output<unknown>();
  readonly onBeforePayloadChange = output<unknown>();
  readonly onDismissAttempt = output<unknown>();
}

type DialogPortalDefaults = {
  container?: UiDialogContentProps["container"];
  inline?: boolean;
};

const DIALOG_PORTAL = new InjectionToken<WritableSignal<DialogPortalDefaults>>("dz-dialog-portal");

export interface DialogPortalProps {
  container?: UiDialogContentProps["container"];
  inline?: boolean;
}

@Component({
  selector: "dz-dialog-portal",
  styles: [HOST],
  template: "<ng-content />",
  providers: [{ provide: DIALOG_PORTAL, useFactory: () => signal<DialogPortalDefaults>({}) }],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogPortal {
  readonly container = input<UiDialogContentProps["container"]>();
  readonly inline = input(false);

  constructor() {
    const defaults = inject(DIALOG_PORTAL);
    effect(() => {
      defaults.set({ container: this.container(), inline: this.inline() });
    });
  }
}

export interface DialogTriggerProps {
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dialog-trigger",
  imports: [UiDialogTrigger],
  styles: [HOST],
  template: `
    <button
      uiDialogTrigger
      type="button"
      [attr.class]="rootClass()"
      [disabled]="disabled() && !focusableWhenDisabled()"
      [attr.aria-disabled]="disabled() && focusableWhenDisabled() ? true : null"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogTrigger {
  readonly disabled = input(false);
  readonly focusableWhenDisabled = input(false);
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dialog__trigger", this.className()),
  );
}

export interface DialogOverlayProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dialog-overlay",
  imports: [UiDialogBackdrop],
  styles: [HOST],
  template: `<div *uiDialogBackdrop [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogOverlay {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dialog__overlay", this.className()),
  );
}

export interface DialogContentProps {
  initialFocus?: UiDialogContentProps["initialFocus"];
  finalFocus?: UiDialogContentProps["finalFocus"];
  keepMounted?: boolean;
  inline?: boolean;
  container?: UiDialogContentProps["container"];
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dialog-content",
  imports: [UiDialogBackdrop, UiDialogContent],
  styles: [HOST],
  template: `
    <div *uiDialogBackdrop class="ui-dialog__overlay"></div>
    <div *uiDialogContent="star()" [attr.class]="rootClass()"><ng-content /></div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogContent {
  readonly initialFocus = input<UiDialogContentProps["initialFocus"]>();
  readonly finalFocus = input<UiDialogContentProps["finalFocus"]>();
  readonly keepMounted = input<boolean>();
  readonly inline = input<boolean>();
  readonly container = input<UiDialogContentProps["container"]>();
  readonly className = input("");
  readonly unstyled = input(false);

  private readonly portal = inject(DIALOG_PORTAL, { optional: true });

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dialog__content", this.className()),
  );

  protected readonly star = computed<Partial<UiDialogContentProps>>(() => ({
    initialFocus: this.initialFocus(),
    finalFocus: this.finalFocus(),
    keepMounted: this.keepMounted(),
    inline: this.inline() ?? this.portal?.()?.inline ?? false,
    container: this.container() ?? this.portal?.()?.container,
  }));
}

export interface DialogHeaderProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dialog-header",
  styles: [HOST],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogHeader {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dialog__header", this.className()),
  );
}

export interface DialogFooterProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dialog-footer",
  styles: [HOST],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogFooter {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dialog__footer", this.className()),
  );
}

export interface DialogTitleProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dialog-title",
  imports: [UiDialogTitle],
  styles: [HOST],
  template: `<h2 uiDialogTitle [attr.class]="rootClass()"><ng-content /></h2>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogTitle {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dialog__title", this.className()),
  );
}

export interface DialogDescriptionProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dialog-description",
  imports: [UiDialogDescription],
  styles: [HOST],
  template: `<p uiDialogDescription [attr.class]="rootClass()"><ng-content /></p>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogDescription {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dialog__description", this.className()),
  );
}

export interface DialogCloseProps {
  value?: string;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-dialog-close",
  imports: [UiDialogClose],
  styles: [HOST],
  template: `
    <button
      uiDialogClose
      type="button"
      [value]="value()"
      [attr.class]="rootClass()"
      (action)="onAction.emit($event)"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DialogClose {
  readonly value = input<string>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onAction = output<unknown>();
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-dialog__close", this.className()),
  );
}
