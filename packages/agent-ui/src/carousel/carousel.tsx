"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Carousel as UICarousel,
  CarouselContent as UICarouselContent,
  CarouselItem as UICarouselItem,
  CarouselNext as UICarouselNext,
  CarouselPrevious as UICarouselPrevious,
  CarouselViewport as UICarouselViewport,
} from "@ui-sdk/react/carousel";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/carousel/carousel.css";

export type CarouselOrientation = "horizontal" | "vertical";

export interface CarouselProps extends Omit<
  ComponentProps<typeof UICarousel>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/** shadcn-shaped carousel on the ui-sdk carousel behavior. */
export function Carousel({ unstyled = false, className, ...props }: CarouselProps) {
  return <UICarousel {...props} className={unstyled ? className : cn("ui-carousel", className)} />;
}

export interface CarouselContentProps extends Omit<
  ComponentProps<typeof UICarouselContent>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/** The scroll viewport and slide track, as one shadcn-shaped part. */
export function CarouselContent({
  unstyled = false,
  className,
  children,
  ...props
}: CarouselContentProps) {
  return (
    <UICarouselViewport className={unstyled ? undefined : "ui-carousel__viewport"}>
      <UICarouselContent
        {...props}
        className={unstyled ? className : cn("ui-carousel__content", className)}
      >
        {children}
      </UICarouselContent>
    </UICarouselViewport>
  );
}

export interface CarouselItemProps extends Omit<
  ComponentProps<typeof UICarouselItem>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CarouselItem({ unstyled = false, className, ...props }: CarouselItemProps) {
  return (
    <UICarouselItem
      {...props}
      className={unstyled ? className : cn("ui-carousel__item", className)}
    />
  );
}

export interface CarouselPreviousProps extends Omit<
  ComponentProps<typeof UICarouselPrevious>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CarouselPrevious({ unstyled = false, className, ...props }: CarouselPreviousProps) {
  return (
    <UICarouselPrevious
      {...props}
      aria-label={props["aria-label"] ?? "Previous slide"}
      className={unstyled ? className : cn("ui-carousel__previous", className)}
    />
  );
}

export interface CarouselNextProps extends Omit<
  ComponentProps<typeof UICarouselNext>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CarouselNext({ unstyled = false, className, ...props }: CarouselNextProps) {
  return (
    <UICarouselNext
      {...props}
      aria-label={props["aria-label"] ?? "Next slide"}
      className={unstyled ? className : cn("ui-carousel__next", className)}
    />
  );
}
