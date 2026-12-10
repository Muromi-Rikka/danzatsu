import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Resizable as UiResizable,
  ResizableHandle as UiResizableHandle,
  ResizablePanel as UiResizablePanel,
} from "@ui-sdk/angular/resizable";
import type { ResizableOptions } from "@ui-sdk/angular/resizable";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/resizable/resizable.css";

export type ResizableDirection = "horizontal" | "vertical";

export interface ResizablePanelGroupProps {
  debug?: boolean;
  /** Each panel's size in percent, in panel order. */
  layout?: readonly number[];
  defaultLayout?: readonly number[];
  /** Direction the panels are laid out in. */
  direction?: ResizableDirection;
  disabled?: boolean;
  step?: number;
  largeStep?: number;
  autoSaveId?: string;
  storage?: ResizableOptions["storage"];
  controller?: ResizableOptions["controller"];
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

/**
 * The SDK paints flex layout and panel sizes on its own host element, and
 * projected panels resolve the group through the logical tree, so every part
 * keeps the SDK directive on the host and the host keeps its own box.
 */
@Component({
  selector: "dz-resizable-panel-group",
  hostDirectives: [
    {
      directive: UiResizable,
      inputs: [
        "debug",
        "layout",
        "defaultLayout",
        "orientation: direction",
        "disabled",
        "step",
        "largeStep",
        "autoSaveId",
        "storage",
        "controller",
      ],
      outputs: [
        "layoutChange: onLayoutChange",
        "beforeLayoutChange: onBeforeLayoutChange",
        "layoutCommit: onLayoutCommit",
      ],
    },
  ],
  host: {
    "[attr.class]": "rootClass()",
    "[attr.data-orientation]": "direction()",
  },
  template: `<ng-content />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResizablePanelGroup {
  readonly debug = input<boolean>();
  readonly layout = input<readonly number[]>();
  readonly defaultLayout = input<readonly number[]>();
  readonly direction = input<ResizableDirection>("horizontal");
  readonly disabled = input<boolean>();
  readonly step = input<number>();
  readonly largeStep = input<number>();
  readonly autoSaveId = input<string>();
  readonly storage = input<ResizableOptions["storage"]>();
  readonly controller = input<ResizableOptions["controller"]>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  readonly onLayoutChange = output<number[]>();
  readonly onBeforeLayoutChange = output<unknown>();
  readonly onLayoutCommit = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-resizable", this.className()),
  );
}

export interface ResizablePanelProps {
  id?: string;
  defaultSize?: number | string;
  minSize?: number | string;
  maxSize?: number | string;
  collapsible?: boolean;
  collapsedSize?: number;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-resizable-panel",
  hostDirectives: [
    {
      directive: UiResizablePanel,
      inputs: ["id", "defaultSize", "minSize", "maxSize", "collapsible", "collapsedSize"],
    },
  ],
  host: { "[attr.class]": "rootClass()" },
  template: `<ng-content />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResizablePanel {
  readonly id = input<string>();
  readonly defaultSize = input<number | string>();
  readonly minSize = input<number | string>();
  readonly maxSize = input<number | string>();
  readonly collapsible = input<boolean>();
  readonly collapsedSize = input<number>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-resizable__panel", this.className()),
  );
}

export interface ResizableHandleProps {
  /** Shows the centered grip that shadcn draws on the handle. */
  withHandle?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-resizable-handle",
  hostDirectives: [{ directive: UiResizableHandle, inputs: ["disabled"] }],
  host: {
    "[attr.class]": "rootClass()",
    "[attr.aria-label]": "ariaLabel() ?? null",
  },
  template: `
    @if (withHandle()) {
      <div class="ui-resizable__grip" aria-hidden="true">
        <svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5">
          <path d="M3 2v6M7 2v6" />
        </svg>
      </div>
    }
    <ng-content />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ResizableHandle {
  readonly withHandle = input(false);
  readonly disabled = input<boolean>();
  readonly ariaLabel = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-resizable__handle", this.className()),
  );
}
