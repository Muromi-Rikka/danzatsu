"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Carousel as UICarousel,
  CarouselContent as UICarouselContent,
  CarouselItem as UICarouselItem,
  CarouselNext as UICarouselNext,
  CarouselPrevious as UICarouselPrevious,
  CarouselViewport as UICarouselViewport,
} from "@ui-sdk/solid/carousel";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/carousel/carousel.css";

export type CarouselOrientation = "horizontal" | "vertical";

type UIRootProps = Parameters<typeof UICarousel>[0];

export interface CarouselProps extends Omit<UIRootProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

/** shadcn-shaped carousel on the ui-sdk solid carousel behavior. */
export function Carousel(props: CarouselProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICarousel {...rest} class={props.unstyled ? props.class : cn("ui-carousel", props.class)} />
  );
}

type UIContentProps = Parameters<typeof UICarouselContent>[0];

export interface CarouselContentProps extends Omit<UIContentProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

/** The scroll viewport and slide track, as one shadcn-shaped part. */
export function CarouselContent(props: CarouselContentProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICarouselViewport class={props.unstyled ? undefined : "ui-carousel__viewport"}>
      <UICarouselContent
        {...rest}
        class={props.unstyled ? props.class : cn("ui-carousel__content", props.class)}
      />
    </UICarouselViewport>
  );
}

type UIItemProps = Parameters<typeof UICarouselItem>[0];

export interface CarouselItemProps extends Omit<UIItemProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CarouselItem(props: CarouselItemProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICarouselItem
      {...rest}
      class={props.unstyled ? props.class : cn("ui-carousel__item", props.class)}
    />
  );
}

type UIPreviousProps = Parameters<typeof UICarouselPrevious>[0];

export interface CarouselPreviousProps extends Omit<UIPreviousProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CarouselPrevious(props: CarouselPreviousProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "aria-label");
  return (
    <UICarouselPrevious
      {...rest}
      aria-label={props["aria-label"] ?? "Previous slide"}
      class={props.unstyled ? props.class : cn("ui-carousel__previous", props.class)}
    />
  );
}

type UINextProps = Parameters<typeof UICarouselNext>[0];

export interface CarouselNextProps extends Omit<UINextProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CarouselNext(props: CarouselNextProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "aria-label");
  return (
    <UICarouselNext
      {...rest}
      aria-label={props["aria-label"] ?? "Next slide"}
      class={props.unstyled ? props.class : cn("ui-carousel__next", props.class)}
    />
  );
}
