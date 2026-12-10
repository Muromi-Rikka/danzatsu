import { defineComponent, h, type PropType } from "vue";
import {
  Carousel as UICarousel,
  CarouselContent as UICarouselContent,
  CarouselItem as UICarouselItem,
  CarouselNext as UICarouselNext,
  CarouselPrevious as UICarouselPrevious,
  CarouselViewport as UICarouselViewport,
} from "@ui-sdk/vue/carousel";
import type { CarouselOptions } from "@ui-sdk/vue/carousel";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/carousel/carousel.css";

export type CarouselOrientation = "horizontal" | "vertical";

export interface CarouselProps {
  unstyled?: boolean;
  className?: string;
  page?: number;
  defaultPage?: number;
  playing?: boolean;
  defaultPlaying?: boolean;
  interval?: number;
  orientation?: CarouselOrientation;
  align?: CarouselOptions["align"];
  slidesPerPage?: CarouselOptions["slidesPerPage"];
  loop?: boolean;
  skipSnaps?: boolean;
  dragFree?: boolean;
  drag?: boolean;
  disabled?: boolean;
  controller?: CarouselOptions["controller"];
  debug?: boolean;
  onPageChange?: (page: number, details?: unknown) => unknown;
  onPageChangeComplete?: (page: number) => unknown;
  onPlayingChange?: (playing: boolean, details?: unknown) => unknown;
}

/** shadcn-shaped carousel on the ui-sdk carousel behavior. */
export const Carousel = defineComponent({
  name: "Carousel",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    page: { type: Number, default: undefined },
    defaultPage: { type: Number, default: undefined },
    playing: { type: Boolean, default: undefined },
    defaultPlaying: { type: Boolean, default: undefined },
    interval: { type: Number, default: undefined },
    orientation: { type: String as PropType<CarouselOrientation>, default: undefined },
    align: { type: String as PropType<CarouselOptions["align"]>, default: undefined },
    slidesPerPage: {
      type: [Number, String] as PropType<CarouselOptions["slidesPerPage"]>,
      default: undefined,
    },
    loop: { type: Boolean, default: undefined },
    skipSnaps: { type: Boolean, default: undefined },
    dragFree: { type: Boolean, default: undefined },
    drag: { type: Boolean, default: undefined },
    disabled: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<CarouselOptions["controller"]>, default: undefined },
    debug: { type: Boolean, default: undefined },
    onPageChange: {
      type: Function as PropType<(page: number, details?: unknown) => unknown>,
      default: undefined,
    },
    onPageChangeComplete: {
      type: Function as PropType<(page: number) => unknown>,
      default: undefined,
    },
    onPlayingChange: {
      type: Function as PropType<(playing: boolean, details?: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-carousel", props.className, attrClass as string | undefined);
      return h(
        UICarousel,
        {
          ...rest,
          page: props.page,
          defaultPage: props.defaultPage,
          playing: props.playing,
          defaultPlaying: props.defaultPlaying,
          interval: props.interval,
          orientation: props.orientation,
          align: props.align,
          slidesPerPage: props.slidesPerPage,
          loop: props.loop,
          skipSnaps: props.skipSnaps,
          dragFree: props.dragFree,
          drag: props.drag,
          disabled: props.disabled,
          controller: props.controller,
          debug: props.debug,
          onPageChange: props.onPageChange,
          onPageChangeComplete: props.onPageChangeComplete,
          onPlayingChange: props.onPlayingChange,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface CarouselContentProps {
  unstyled?: boolean;
  className?: string;
}

/** The scroll viewport and slide track, as one shadcn-shaped part. */
export const CarouselContent = defineComponent({
  name: "CarouselContent",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const contentClass = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-carousel__content", props.className, attrClass as string | undefined);
      return h(
        UICarouselViewport,
        { class: props.unstyled ? undefined : "ui-carousel__viewport" },
        {
          default: () => h(UICarouselContent, { ...rest, class: contentClass || undefined }, slots),
        },
      );
    };
  },
});

export interface CarouselItemProps {
  unstyled?: boolean;
  className?: string;
}

export const CarouselItem = defineComponent({
  name: "CarouselItem",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-carousel__item", props.className, attrClass as string | undefined);
      return h(UICarouselItem, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export interface CarouselPreviousProps {
  unstyled?: boolean;
  className?: string;
  controller?: CarouselOptions["controller"];
}

export const CarouselPrevious = defineComponent({
  name: "CarouselPrevious",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    controller: { type: Object as PropType<CarouselOptions["controller"]>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-carousel__previous", props.className, attrClass as string | undefined);
      return h(
        UICarouselPrevious,
        {
          ...rest,
          controller: props.controller,
          "aria-label": (rest["aria-label"] as string | undefined) ?? "Previous slide",
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface CarouselNextProps {
  unstyled?: boolean;
  className?: string;
  controller?: CarouselOptions["controller"];
}

export const CarouselNext = defineComponent({
  name: "CarouselNext",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    controller: { type: Object as PropType<CarouselOptions["controller"]>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-carousel__next", props.className, attrClass as string | undefined);
      return h(
        UICarouselNext,
        {
          ...rest,
          controller: props.controller,
          "aria-label": (rest["aria-label"] as string | undefined) ?? "Next slide",
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});
