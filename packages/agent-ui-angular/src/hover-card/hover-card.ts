import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import {
  HoverCard as UiHoverCard,
  HoverCardContent as UiHoverCardContent,
  HoverCardTrigger as UiHoverCardTrigger,
} from "@ui-sdk/angular/hover-card";
import type {
  HoverCardContentProps as UiHoverCardContentProps,
  HoverCardOptions,
  HoverCardTriggerProps as UiHoverCardTriggerProps,
} from "@ui-sdk/angular/hover-card";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/hover-card/hover-card.css";

export interface HoverCardProps {
  open?: boolean;
  defaultOpen?: boolean;
  delay?: number;
  closeDelay?: number;
  disabled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-hover-card",
  hostDirectives: [
    {
      directive: UiHoverCard,
      inputs: [
        "open",
        "defaultOpen",
        "delay",
        "closeDelay",
        "disabled",
        "controller",
        "container",
        "debug",
      ],
      outputs: [
        "openChange: onOpenChange",
        "beforeOpenChange: onBeforeOpenChange",
        "openChangeComplete: onOpenChangeComplete",
        "payloadChange: onPayloadChange",
        "beforePayloadChange: onBeforePayloadChange",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HoverCard {
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly delay = input<number>();
  readonly closeDelay = input<number>();
  readonly disabled = input<boolean>();
  readonly controller = input<HoverCardOptions["controller"]>();
  readonly container = input<HoverCardOptions["container"]>();
  readonly debug = input<boolean>();
}

export interface HoverCardTriggerProps {
  payload?: UiHoverCardTriggerProps["payload"];
  controller?: UiHoverCardTriggerProps["controller"];
  href?: string;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-hover-card-trigger",
  imports: [UiHoverCardTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <a
      uiHoverCardTrigger
      [attr.class]="rootClass()"
      [attr.href]="href() ?? null"
      [payload]="payload()"
      [controller]="controller()"
    >
      <ng-content />
    </a>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HoverCardTrigger {
  readonly payload = input<UiHoverCardTriggerProps["payload"]>();
  readonly controller = input<UiHoverCardTriggerProps["controller"]>();
  readonly href = input<string>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-hover-card__trigger", this.className()),
  );
}

export interface HoverCardContentProps {
  side?: UiHoverCardContentProps["side"];
  align?: UiHoverCardContentProps["align"];
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: UiHoverCardContentProps["anchor"];
  keepMounted?: boolean;
  container?: UiHoverCardContentProps["container"];
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-hover-card-content",
  imports: [UiHoverCardContent],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiHoverCardContent
      [attr.class]="rootClass()"
      [side]="side()"
      [align]="align()"
      [sideOffset]="sideOffset()"
      [alignOffset]="alignOffset()"
      [collisionPadding]="collisionPadding()"
      [arrowPadding]="arrowPadding()"
      [anchor]="anchor()"
      [keepMounted]="keepMounted()"
      [container]="container()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HoverCardContent {
  readonly side = input<UiHoverCardContentProps["side"]>();
  readonly align = input<UiHoverCardContentProps["align"]>("center");
  readonly sideOffset = input(4);
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<UiHoverCardContentProps["anchor"]>();
  readonly keepMounted = input<boolean>();
  readonly container = input<UiHoverCardContentProps["container"]>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-hover-card__content", this.className()),
  );
}
