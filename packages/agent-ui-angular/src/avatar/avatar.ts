import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Avatar as UiAvatar,
  AvatarFallback as UiAvatarFallback,
  AvatarImage as UiAvatarImage,
  type AvatarLoadingStatus,
  type AvatarLoadingStatusChange,
} from "@ui-sdk/angular/avatar";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/avatar/avatar.css";

export type AvatarSize = "default" | "sm" | "lg";

export interface AvatarProps {
  /** Control diameter; rendered as `data-size`. */
  size?: AvatarSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Runs when the image's loading status changes. */
  onLoadingStatusChange?: (status: AvatarLoadingStatus) => void;
  /** Runs before the status changes; `change.cancel()` keeps the current one. */
  onBeforeLoadingStatusChange?: (change: AvatarLoadingStatusChange) => void;
  className?: string;
}

/**
 * shadcn-shaped avatar on the ui-sdk avatar behavior, which swaps the image
 * for its fallback while loading or after a failure.
 */
@Component({
  selector: "dz-avatar",
  hostDirectives: [
    {
      directive: UiAvatar,
      inputs: ["debug"],
      outputs: [
        "loadingStatusChange: onLoadingStatusChange",
        "beforeLoadingStatusChange: onBeforeLoadingStatusChange",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span
      [attr.class]="rootClass()"
      [attr.data-size]="sizeAttr()"
      [attr.aria-label]="ariaLabel() ?? null"
    >
      <ng-content />
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Avatar {
  readonly size = input<AvatarSize>("default");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly debug = input(false);
  readonly ariaLabel = input<string>();
  readonly onLoadingStatusChange = output<AvatarLoadingStatus>();
  readonly onBeforeLoadingStatusChange = output<AvatarLoadingStatusChange>();

  protected readonly sizeAttr = computed(() => (this.unstyled() ? null : this.size()));
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-avatar", this.className()),
  );
}

export interface AvatarImageProps {
  src?: string;
  alt?: string;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-avatar-image",
  imports: [UiAvatarImage],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <img
      uiAvatarImage
      [attr.class]="rootClass()"
      [attr.src]="src() ?? null"
      [attr.alt]="alt() ?? null"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarImage {
  readonly src = input<string>();
  readonly alt = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-avatar__image", this.className()),
  );
}

export interface AvatarFallbackProps {
  delay?: number;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-avatar-fallback",
  imports: [UiAvatarFallback],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span uiAvatarFallback [delay]="delay() ?? null" [attr.class]="rootClass()">
      <ng-content />
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarFallback {
  readonly delay = input<number>();
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-avatar__fallback", this.className()),
  );
}

export interface AvatarBadgeProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-avatar-badge",
  styles: [":where(:host) { display: contents; }"],
  template: `<span [attr.class]="rootClass()"><ng-content /></span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarBadge {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-avatar__badge", this.className()),
  );
}

export interface AvatarGroupProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-avatar-group",
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarGroup {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-avatar__group", this.className()),
  );
}
