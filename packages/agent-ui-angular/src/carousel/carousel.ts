import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Carousel as UiCarousel,
  CarouselContent as UiCarouselContent,
  CarouselItem as UiCarouselItem,
  CarouselNext as UiCarouselNext,
  CarouselPrevious as UiCarouselPrevious,
  CarouselViewport as UiCarouselViewport,
} from "@ui-sdk/angular/carousel";
import type { CarouselPageChange, CarouselPlayingChange } from "@ui-sdk/angular/carousel";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/carousel/carousel.css";

export type CarouselOrientation = "horizontal" | "vertical";

export interface CarouselProps {
  page?: number;
  defaultPage?: number;
  playing?: boolean;
  defaultPlaying?: boolean;
  interval?: number;
  orientation?: CarouselOrientation;
  align?: "start" | "center" | "end";
  slidesPerPage?: number | "auto";
  loop?: boolean;
  skipSnaps?: boolean;
  dragFree?: boolean;
  drag?: boolean;
  disabled?: boolean;
  controller?: unknown;
  debug?: boolean;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
  "aria-label"?: string;
  onPageChange?: (page: number) => void;
  onBeforePageChange?: (change: CarouselPageChange) => void;
  onPageChangeComplete?: (page: number) => void;
  onPlayingChange?: (playing: boolean) => void;
  onBeforePlayingChange?: (change: CarouselPlayingChange) => void;
}

/** shadcn-shaped carousel on the ui-sdk carousel behavior. */
@Component({
  selector: "dz-carousel",
  hostDirectives: [
    {
      directive: UiCarousel,
      inputs: [
        "debug",
        "page",
        "defaultPage",
        "playing",
        "defaultPlaying",
        "interval",
        "orientation",
        "align",
        "slidesPerPage",
        "loop",
        "skipSnaps",
        "dragFree",
        "drag",
        "disabled",
        "controller",
      ],
      outputs: [
        "pageChange: onPageChange",
        "beforePageChange: onBeforePageChange",
        "pageChangeComplete: onPageChangeComplete",
        "playingChange: onPlayingChange",
        "beforePlayingChange: onBeforePlayingChange",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()" [attr.style]="styleText()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Carousel {
  readonly page = input<number>();
  readonly defaultPage = input<number>();
  readonly playing = input<boolean>();
  readonly defaultPlaying = input<boolean>();
  readonly interval = input<number>();
  readonly orientation = input<CarouselOrientation>();
  readonly align = input<"start" | "center" | "end">();
  readonly slidesPerPage = input<number | "auto">();
  readonly loop = input<boolean>();
  readonly skipSnaps = input<boolean>();
  readonly dragFree = input<boolean>();
  readonly drag = input<boolean>();
  readonly disabled = input<boolean>();
  readonly controller = input<any>();
  readonly debug = input<boolean>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  readonly onPageChange = output<number>();
  readonly onBeforePageChange = output<CarouselPageChange>();
  readonly onPageChangeComplete = output<number>();
  readonly onPlayingChange = output<boolean>();
  readonly onBeforePlayingChange = output<CarouselPlayingChange>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-carousel", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface CarouselContentProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

/** The scroll viewport and slide track, as one shadcn-shaped part. */
@Component({
  selector: "dz-carousel-content",
  imports: [UiCarouselViewport, UiCarouselContent],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div uiCarouselViewport [attr.class]="viewportClass()">
      <div uiCarouselContent [attr.class]="rootClass()" [attr.style]="styleText()">
        <ng-content />
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CarouselContent {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly viewportClass = computed(() =>
    this.unstyled() ? null : "ui-carousel__viewport",
  );
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-carousel__content", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface CarouselItemProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-carousel-item",
  imports: [UiCarouselItem],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div uiCarouselItem [attr.class]="rootClass()" [attr.style]="styleText()">
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CarouselItem {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-carousel__item", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface CarouselPreviousProps {
  controller?: unknown;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
  "aria-label"?: string;
}

@Component({
  selector: "dz-carousel-previous",
  imports: [UiCarouselPrevious],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiCarouselPrevious
      type="button"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
      [attr.aria-label]="ariaLabel() ?? 'Previous slide'"
      [controller]="controller()"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CarouselPrevious {
  readonly controller = input<any>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-carousel__previous", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface CarouselNextProps {
  controller?: unknown;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
  "aria-label"?: string;
}

@Component({
  selector: "dz-carousel-next",
  imports: [UiCarouselNext],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <button
      uiCarouselNext
      type="button"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
      [attr.aria-label]="ariaLabel() ?? 'Next slide'"
      [controller]="controller()"
    >
      <ng-content />
    </button>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CarouselNext {
  readonly controller = input<any>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-carousel__next", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}
