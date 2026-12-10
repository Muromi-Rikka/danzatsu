import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import {
  ScrollArea as UiScrollArea,
  ScrollAreaContent as UiScrollAreaContent,
  ScrollAreaScrollbar as UiScrollAreaScrollbar,
  ScrollAreaThumb as UiScrollAreaThumb,
  ScrollAreaViewport as UiScrollAreaViewport,
} from "@ui-sdk/angular/scroll-area";
import type { ScrollAreaOptions } from "@ui-sdk/angular/scroll-area";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/scroll-area/scroll-area.css";

export type ScrollBarOrientation = "vertical" | "horizontal";

export interface ScrollAreaProps {
  debug?: boolean;
  /** When the scrollbars show: "auto", "always", "scroll", "hover". */
  type?: ScrollAreaOptions["type"];
  scrollHideDelay?: number;
  stickToEnd?: boolean;
  controller?: ScrollAreaOptions["controller"];
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-scroll-area",
  imports: [UiScrollAreaViewport, UiScrollAreaContent, UiScrollAreaScrollbar, UiScrollAreaThumb],
  hostDirectives: [
    {
      directive: UiScrollArea,
      inputs: ["debug", "type", "scrollHideDelay", "stickToEnd", "controller"],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()" [attr.style]="styleText()">
      <div uiScrollAreaViewport [attr.class]="viewportClass()">
        <div uiScrollAreaContent [attr.class]="contentClass()"><ng-content /></div>
      </div>
      <div uiScrollAreaScrollbar orientation="vertical" [attr.class]="scrollbarClass()">
        <div uiScrollAreaThumb [attr.class]="thumbClass()"></div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScrollArea {
  readonly debug = input<boolean>();
  readonly type = input<ScrollAreaOptions["type"]>();
  readonly scrollHideDelay = input<number>();
  readonly stickToEnd = input<boolean>();
  readonly controller = input<ScrollAreaOptions["controller"]>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-scroll-area", this.className()),
  );
  protected readonly viewportClass = computed(() =>
    this.unstyled() ? "" : "ui-scroll-area__viewport",
  );
  protected readonly contentClass = computed(() =>
    this.unstyled() ? "" : "ui-scroll-area__content",
  );
  protected readonly scrollbarClass = computed(() =>
    this.unstyled() ? "" : "ui-scroll-area__scrollbar",
  );
  protected readonly thumbClass = computed(() => (this.unstyled() ? "" : "ui-scroll-area__thumb"));
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface ScrollBarProps {
  /** Axis the scrollbar scrolls; rendered as `data-orientation`. */
  orientation?: ScrollBarOrientation;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-scroll-bar",
  imports: [UiScrollAreaScrollbar, UiScrollAreaThumb],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiScrollAreaScrollbar
      [orientation]="orientation()"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
    >
      <div uiScrollAreaThumb [attr.class]="thumbClass()"></div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScrollBar {
  readonly orientation = input<ScrollBarOrientation>("vertical");
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-scroll-area__scrollbar", this.className()),
  );
  protected readonly thumbClass = computed(() => (this.unstyled() ? "" : "ui-scroll-area__thumb"));
  protected readonly styleText = computed(() => cssText(this.style()));
}
