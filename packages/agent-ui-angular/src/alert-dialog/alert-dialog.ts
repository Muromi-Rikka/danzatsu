import {
  ChangeDetectionStrategy,
  Component,
  InjectionToken,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import type { Signal, WritableSignal } from "@angular/core";
import {
  AlertDialog as UiAlertDialog,
  AlertDialogBackdrop as UiAlertDialogBackdrop,
  AlertDialogClose as UiAlertDialogClose,
  AlertDialogContent as UiAlertDialogContent,
  AlertDialogDescription as UiAlertDialogDescription,
  AlertDialogTitle as UiAlertDialogTitle,
  AlertDialogTrigger as UiAlertDialogTrigger,
} from "@ui-sdk/angular/alert-dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/alert-dialog/alert-dialog.css";

export type AlertDialogSize = "default" | "sm";
export type AlertDialogActionVariant = "default" | "destructive" | "outline";

type PopupContainer = Element | DocumentFragment | null | undefined;

const HOST = ":where(:host) { display: contents; }";

export interface AlertDialogProps {
  /** Whether the alert dialog is open. */
  open?: boolean;
  /** Whether the alert dialog starts open, when uncontrolled. */
  defaultOpen?: boolean;
  /** Whether Escape can close it; an alert dialog waits for an explicit answer. */
  dismissible?: boolean;
  persistentElements?: (string | Element)[] | undefined;
  pendingAnnouncement?: string;
  controller?: unknown;
  debug?: boolean;
  container?: PopupContainer;
}

/**
 * shadcn-shaped alert dialog on the ui-sdk dialog behavior: it waits for an
 * explicit answer, and Escape or an outside press does not dismiss it.
 */
@Component({
  selector: "dz-alert-dialog",
  hostDirectives: [
    {
      directive: UiAlertDialog,
      inputs: [
        "open",
        "defaultOpen",
        "dismissible",
        "persistentElements",
        "pendingAnnouncement",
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
export class AlertDialog {
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly dismissible = input<boolean>();
  readonly persistentElements = input<(string | Element)[]>();
  readonly pendingAnnouncement = input<string>();
  readonly controller = input<any>();
  readonly debug = input(false);
  readonly container = input<PopupContainer>();

  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<unknown>();
  readonly onOpenChangeComplete = output<boolean>();
  readonly onPayloadChange = output<unknown>();
  readonly onBeforePayloadChange = output<unknown>();
  readonly onDismissAttempt = output<unknown>();
}

interface AlertDialogPortalDefaults {
  container?: PopupContainer;
  inline?: boolean;
}

const ALERT_DIALOG_PORTAL = new InjectionToken<WritableSignal<AlertDialogPortalDefaults>>(
  "AlertDialogPortalDefaults",
);

export interface AlertDialogPortalProps {
  /** Renders the popup into this element instead of in place. */
  container?: PopupContainer;
  /** Keeps the dialog and its overlay where they are in the page. */
  inline?: boolean;
}

@Component({
  selector: "dz-alert-dialog-portal",
  styles: [HOST],
  providers: [
    { provide: ALERT_DIALOG_PORTAL, useFactory: () => signal<AlertDialogPortalDefaults>({}) },
  ],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDialogPortal {
  readonly container = input<PopupContainer>();
  readonly inline = input<boolean>();

  private readonly defaults = inject(ALERT_DIALOG_PORTAL);

  constructor() {
    effect(() => {
      this.defaults.set({ container: this.container(), inline: this.inline() });
    });
  }
}

export interface AlertDialogTriggerProps {
  disabled?: boolean;
  focusableWhenDisabled?: boolean;
  payload?: unknown;
  shortcut?: string;
  controller?: unknown;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-alert-dialog-trigger",
  imports: [UiAlertDialogTrigger],
  styles: [HOST],
  template: `
    <button
      uiAlertDialogTrigger
      [attr.class]="rootClass()"
      [disabled]="disabled()"
      [focusableWhenDisabled]="focusableWhenDisabled()"
      [shortcut]="shortcut() ?? null"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDialogTrigger {
  readonly disabled = input(false);
  readonly focusableWhenDisabled = input(false);
  readonly payload = input<any>();
  readonly shortcut = input<string>();
  readonly controller = input<any>();
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert-dialog__trigger", this.className()),
  );
}

export interface AlertDialogOverlayProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-alert-dialog-overlay",
  imports: [UiAlertDialogBackdrop],
  styles: [HOST],
  template: `<div *uiAlertDialogBackdrop [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDialogOverlay {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert-dialog__overlay", this.className()),
  );
}

export interface AlertDialogContentProps {
  /** Panel width; rendered as `data-size` for the stylesheet. */
  size?: AlertDialogSize;
  unstyled?: boolean;
  className?: string;
  /** Renders the dialog where it is in the page instead of above it. */
  inline?: boolean;
  container?: PopupContainer;
}

@Component({
  selector: "dz-alert-dialog-content",
  imports: [UiAlertDialogContent, AlertDialogOverlay],
  styles: [HOST],
  template: `
    <dz-alert-dialog-overlay />
    <div
      *uiAlertDialogContent="let dialog; inline: isInline(); container: containerValue()"
      [attr.class]="rootClass()"
      [attr.data-size]="sizeAttr()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDialogContent {
  readonly size = input<AlertDialogSize>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly inline = input<boolean>();
  readonly container = input<PopupContainer>();

  private readonly defaults = inject(ALERT_DIALOG_PORTAL, { optional: true });

  protected readonly isInline = computed(() => this.inline() ?? this.defaults?.()?.inline ?? false);
  protected readonly containerValue = computed<PopupContainer>(
    () => this.container() ?? this.defaults?.()?.container,
  );
  protected readonly sizeAttr = computed(() => (this.unstyled() ? null : this.size()));
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert-dialog__content", this.className()),
  );
}

export interface AlertDialogHeaderProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-alert-dialog-header",
  styles: [HOST],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDialogHeader {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert-dialog__header", this.className()),
  );
}

export interface AlertDialogFooterProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-alert-dialog-footer",
  styles: [HOST],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDialogFooter {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert-dialog__footer", this.className()),
  );
}

export interface AlertDialogTitleProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-alert-dialog-title",
  imports: [UiAlertDialogTitle],
  styles: [HOST],
  template: `<h2 uiAlertDialogTitle [attr.class]="rootClass()"><ng-content /></h2>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDialogTitle {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert-dialog__title", this.className()),
  );
}

export interface AlertDialogDescriptionProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-alert-dialog-description",
  imports: [UiAlertDialogDescription],
  styles: [HOST],
  template: `<p uiAlertDialogDescription [attr.class]="rootClass()"><ng-content /></p>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDialogDescription {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert-dialog__description", this.className()),
  );
}

export interface AlertDialogActionProps {
  /** Visual treatment; rendered as `data-variant` for the stylesheet. */
  variant?: AlertDialogActionVariant;
  /** Control height and padding; rendered as `data-size`. */
  size?: "default" | "sm";
  value?: string;
  unstyled?: boolean;
  className?: string;
  /** Runs before the dialog closes; a Promise keeps it open while it runs. */
  action?: unknown;
}

@Component({
  selector: "dz-alert-dialog-action",
  imports: [UiAlertDialogClose],
  styles: [HOST],
  template: `
    <button
      uiAlertDialogClose
      [attr.class]="rootClass()"
      [attr.data-variant]="variantAttr()"
      [attr.data-size]="sizeAttr()"
      [value]="value()"
      (action)="onAction.emit($event)"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDialogAction {
  readonly variant = input<AlertDialogActionVariant>("default");
  readonly size = input<"default" | "sm">("default");
  readonly value = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly onAction = output<unknown>();

  protected readonly variantAttr = computed(() => (this.unstyled() ? null : this.variant()));
  protected readonly sizeAttr = computed(() => (this.unstyled() ? null : this.size()));
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert-dialog__action", this.className()),
  );
}

export interface AlertDialogCancelProps {
  variant?: AlertDialogActionVariant;
  size?: "default" | "sm";
  value?: string;
  unstyled?: boolean;
  className?: string;
  action?: unknown;
}

@Component({
  selector: "dz-alert-dialog-cancel",
  imports: [UiAlertDialogClose],
  styles: [HOST],
  template: `
    <button
      uiAlertDialogClose
      [attr.class]="rootClass()"
      [attr.data-variant]="variantAttr()"
      [attr.data-size]="sizeAttr()"
      [value]="value()"
      (action)="onAction.emit($event)"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AlertDialogCancel {
  readonly variant = input<AlertDialogActionVariant>("outline");
  readonly size = input<"default" | "sm">("default");
  readonly value = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly onAction = output<unknown>();

  protected readonly variantAttr = computed(() => (this.unstyled() ? null : this.variant()));
  protected readonly sizeAttr = computed(() => (this.unstyled() ? null : this.size()));
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-alert-dialog__action", this.className()),
  );
}
