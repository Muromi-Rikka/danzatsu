import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Toast as UiToast,
  ToastAction as UiToastAction,
  ToastClose as UiToastClose,
  ToastDescription as UiToastDescription,
  ToastRegion as UiToastRegion,
  ToastTitle as UiToastTitle,
  toast as sharedToast,
} from "@ui-sdk/angular/toast";
import type {
  Toaster as SdkToaster,
  ToastContent,
  ToastData,
  ToastRegionOptions,
  ToastType,
} from "@ui-sdk/angular/toast";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toast/toast.css";

export interface ToasterProps {
  /** Edge the region sits on. */
  side?: ToastRegionOptions["side"];
  /** Where along that edge the region sits. */
  align?: ToastRegionOptions["align"];
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  toaster?: SdkToaster<ToastContent>;
  maxVisible?: number;
  expanded?: boolean;
  shortcut?: ToastRegionOptions["shortcut"];
  pendingAnnouncement?: string;
  debug?: boolean;
  container?: Element | DocumentFragment | null;
}

export interface ToastProps {
  /** The toast it shows, from the region's `state().toasts`. */
  toast: ToastData<ToastContent>;
  /** Notification type; rendered as `data-type`. */
  type?: ToastType;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

export interface ToastTitleProps {
  unstyled?: boolean;
  className?: string;
}

export interface ToastDescriptionProps {
  unstyled?: boolean;
  className?: string;
}

export interface ToastActionProps {
  unstyled?: boolean;
  className?: string;
  dismiss?: boolean;
  onAction?: (details: unknown) => void;
}

export interface ToastCloseProps {
  unstyled?: boolean;
  className?: string;
  onAction?: (details: unknown) => void;
}

export interface UseToastReturn {
  /** Shows a toast from anywhere: `toast("Saved")`, `toast.success(...)`. */
  toast: typeof sharedToast;
  /** Closes one toast by id, or every toast without one. */
  dismiss: (id?: string) => void;
}

/**
 * shadcn-shaped toast region on the ui-sdk toast behavior: stacking, timers,
 * swipe dismissal, Escape and screen-reader announcements come from
 * `@ui-sdk/angular`.
 */
@Component({
  selector: "dz-toaster",
  imports: [UiToastRegion, UiToast, UiToastTitle, UiToastDescription, UiToastAction, UiToastClose],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section
      uiToastRegion
      #region="uiToastRegion"
      [toaster]="toaster() ?? toast"
      [side]="side()"
      [align]="align()"
      [maxVisible]="maxVisible()"
      [expanded]="expanded()"
      [shortcut]="shortcut()"
      [pendingAnnouncement]="pendingAnnouncement()"
      [debug]="debug()"
      [container]="container()"
      [attr.class]="rootClass()"
    >
      @for (item of region.state().toasts; track item.toast.id) {
        <li [uiToast]="item.toast" [attr.class]="toastClass()">
          <div class="ui-toast__content">
            <div uiToastTitle [attr.class]="titleClass()"></div>
            <div uiToastDescription [attr.class]="descriptionClass()"></div>
          </div>
          <button uiToastAction type="button" [attr.class]="actionClass()"></button>
          <button uiToastClose type="button" aria-label="Close" [attr.class]="closeClass()">
            <svg
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              aria-hidden="true"
            >
              <path d="M4 4l8 8M12 4L4 12" />
            </svg>
          </button>
        </li>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Toaster {
  readonly side = input<ToastRegionOptions["side"]>();
  readonly align = input<ToastRegionOptions["align"]>();
  readonly toaster = input<SdkToaster>();
  readonly maxVisible = input<number>();
  readonly expanded = input<boolean>();
  readonly shortcut = input<ToastRegionOptions["shortcut"]>();
  readonly pendingAnnouncement = input<string>();
  readonly debug = input<boolean>();
  readonly container = input<Element | DocumentFragment | null>();
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly toast = sharedToast;

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-toast-region", this.className()),
  );
  protected readonly toastClass = computed(() => (this.unstyled() ? "" : "ui-toast"));
  protected readonly titleClass = computed(() => (this.unstyled() ? "" : "ui-toast__title"));
  protected readonly descriptionClass = computed(() =>
    this.unstyled() ? "" : "ui-toast__description",
  );
  protected readonly actionClass = computed(() => (this.unstyled() ? "" : "ui-toast__action"));
  protected readonly closeClass = computed(() => (this.unstyled() ? "" : "ui-toast__close"));
}

@Component({
  selector: "dz-toast",
  hostDirectives: [{ directive: UiToast, inputs: ["uiToast: toast"] }],
  host: {
    "[class]": "rootClass()",
    "[attr.data-type]": "type() ?? null",
  },
  styles: [":where(:host) { display: block; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Toast {
  readonly toast = input.required<ToastData<ToastContent>>();
  readonly type = input<ToastType>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-toast", this.className()),
  );
}

@Component({
  selector: "dz-toast-title",
  hostDirectives: [{ directive: UiToastTitle, inputs: [] }],
  host: { "[class]": "rootClass()" },
  styles: [":where(:host) { display: block; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastTitle {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-toast__title", this.className()),
  );
}

@Component({
  selector: "dz-toast-description",
  hostDirectives: [{ directive: UiToastDescription, inputs: [] }],
  host: { "[class]": "rootClass()" },
  styles: [":where(:host) { display: block; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastDescription {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-toast__description", this.className()),
  );
}

@Component({
  selector: "dz-toast-action",
  hostDirectives: [
    { directive: UiToastAction, inputs: ["dismiss"], outputs: ["action: onAction"] },
  ],
  host: { "[class]": "rootClass()" },
  styles: [":where(:host) { display: inline-flex; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastAction {
  readonly dismiss = input<boolean>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly onAction = output<unknown>();
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-toast__action", this.className()),
  );
}

@Component({
  selector: "dz-toast-close",
  hostDirectives: [{ directive: UiToastClose, inputs: [], outputs: ["action: onAction"] }],
  host: { "[class]": "rootClass()" },
  styles: [":where(:host) { display: inline-flex; }"],
  template: `
    <ng-content>
      <svg
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >
        <path d="M4 4l8 8M12 4L4 12" />
      </svg>
    </ng-content>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToastClose {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly onAction = output<unknown>();
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-toast__close", this.className()),
  );
}

/** The shared toaster and a dismiss helper, in the shape shadcn's `useToast` returns. */
export function useToast(): UseToastReturn {
  return { toast: sharedToast, dismiss: (id) => sharedToast.dismiss(id) };
}
