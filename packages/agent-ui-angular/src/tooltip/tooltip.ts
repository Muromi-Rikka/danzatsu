import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  Injectable,
  input,
  output,
  signal,
  untracked,
} from "@angular/core";
import {
  Tooltip as UiTooltip,
  TooltipArrow as UiTooltipArrow,
  TooltipContent as UiTooltipContent,
  TooltipTrigger as UiTooltipTrigger,
} from "@ui-sdk/angular/tooltip";
import type {
  TooltipContentProps as SdkTooltipContentProps,
  TooltipOptions,
} from "@ui-sdk/angular/tooltip";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/tooltip/tooltip.css";

export type PopupContainer = Element | DocumentFragment | null | undefined;

let tooltipId = 0;

/** The open delay shared by tooltips below a provider. */
@Injectable()
export class TooltipDelay {
  readonly value = signal<number | undefined>(undefined);
}

export interface TooltipProviderProps {
  /** Milliseconds the pointer rests before a tooltip opens; defaults to 0. */
  delayDuration?: number;
}

/**
 * Supplies the open delay shared by the tooltips below it. It renders no
 * element, so the tooltip behavior stays in `@ui-sdk/angular`.
 */
@Component({
  selector: "dz-tooltip-provider",
  providers: [TooltipDelay],
  styles: [":where(:host) { display: contents; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TooltipProvider {
  private readonly context = inject(TooltipDelay);
  readonly delayDuration = input(0);

  constructor() {
    effect(() => this.context.value.set(this.delayDuration()));
  }
}

export interface TooltipProps {
  open?: boolean;
  defaultOpen?: boolean;
  /** Milliseconds the pointer rests before the tooltip opens. */
  delay?: number;
  closeDelay?: number;
  disabled?: boolean;
  toggleable?: boolean;
  closeOnPress?: boolean;
  type?: "label" | "description";
  shortcut?: string;
  controller?: TooltipOptions["controller"];
  container?: PopupContainer;
  debug?: boolean;
  onOpenChange?: (open: boolean) => void;
  onBeforeOpenChange?: (change: unknown) => void;
  onOpenChangeComplete?: (open: boolean) => void;
  onPayloadChange?: (payload: unknown) => void;
  onBeforePayloadChange?: (change: unknown) => void;
}

/**
 * A short label or hint that appears when the pointer rests on its trigger or
 * keyboard focus reaches it.
 */
@Component({
  selector: "dz-tooltip",
  hostDirectives: [
    {
      directive: UiTooltip,
      inputs: [
        "open",
        "defaultOpen",
        "closeDelay",
        "disabled",
        "toggleable",
        "closeOnPress",
        "type",
        "shortcut",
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
export class Tooltip {
  private readonly ui = inject(UiTooltip);
  private readonly inherited = inject(TooltipDelay, { optional: true });

  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly delay = input<number>();
  readonly closeDelay = input<number>();
  readonly disabled = input<boolean>();
  readonly toggleable = input<boolean>();
  readonly closeOnPress = input<boolean>();
  readonly type = input<"label" | "description">();
  readonly shortcut = input<string>();
  readonly controller = input<TooltipOptions["controller"]>();
  readonly container = input<PopupContainer>();
  readonly debug = input<boolean>();
  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<unknown>();
  readonly onOpenChangeComplete = output<boolean>();
  readonly onPayloadChange = output<unknown>();
  readonly onBeforePayloadChange = output<unknown>();

  private readonly id = `dz-tooltip-${tooltipId++}`;

  constructor() {
    effect(() => {
      const delay = this.delay() ?? this.inherited?.value();
      untracked(() => this.ui.handle.instance?.setOptions({ id: this.id, delay }));
    });
  }
}

export type TooltipTriggerProps = {
  unstyled?: boolean;
  className?: string;
  payload?: unknown;
  controller?: unknown;
};

@Component({
  selector: "dz-tooltip-trigger",
  imports: [UiTooltipTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiTooltipTrigger
      [attr.class]="rootClass()"
      [payload]="payload()"
      [controller]="controller()"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TooltipTrigger {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly payload = input<any>();
  readonly controller = input<any>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-tooltip__trigger", this.className()),
  );
}

export interface TooltipContentProps {
  unstyled?: boolean;
  className?: string;
  side?: SdkTooltipContentProps["side"];
  align?: SdkTooltipContentProps["align"];
  sideOffset?: number;
  alignOffset?: number;
  collisionPadding?: number;
  arrowPadding?: number;
  anchor?: SdkTooltipContentProps["anchor"];
  container?: PopupContainer;
}

@Component({
  selector: "dz-tooltip-content",
  imports: [UiTooltipContent, UiTooltipArrow],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <ng-container
      *uiTooltipContent="
        let state;
        side: side();
        align: align();
        sideOffset: sideOffset() ?? 0;
        alignOffset: alignOffset();
        collisionPadding: collisionPadding();
        arrowPadding: arrowPadding();
        anchor: anchor();
        container: container()
      "
    >
      <div [attr.class]="rootClass()">
        <ng-content />
        <div uiTooltipArrow class="ui-tooltip__arrow"></div>
      </div>
    </ng-container>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TooltipContent {
  readonly side = input<SdkTooltipContentProps["side"]>();
  readonly align = input<SdkTooltipContentProps["align"]>();
  readonly sideOffset = input<number>();
  readonly alignOffset = input<number>();
  readonly collisionPadding = input<number>();
  readonly arrowPadding = input<number>();
  readonly anchor = input<SdkTooltipContentProps["anchor"]>();
  readonly container = input<PopupContainer>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-tooltip__content", this.className()),
  );
}
