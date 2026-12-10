"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Slider as UISlider,
  SliderControl as UISliderControl,
  SliderIndicator as UISliderIndicator,
  SliderThumb as UISliderThumb,
  SliderTrack as UISliderTrack,
} from "@ui-sdk/react/slider";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/slider/slider.css";

type UISliderProps = ComponentProps<typeof UISlider>;
type UISliderTrackProps = ComponentProps<typeof UISliderTrack>;
type UISliderThumbProps = ComponentProps<typeof UISliderThumb>;

export interface SliderProps extends Omit<UISliderProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface SliderTrackProps extends Omit<UISliderTrackProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the track's base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface SliderThumbProps extends Omit<UISliderThumbProps, "className" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

/**
 * shadcn-shaped slider on the ui-sdk primitive. The track part owns the press
 * area, the rail and the filled indicator; thumbs carry the native range
 * input that takes focus and the arrow keys.
 */
export function Slider({ unstyled = false, className, ...props }: SliderProps) {
  const styled = !unstyled;
  return <UISlider {...props} className={styled ? cn("ui-slider", className) : className} />;
}

export function SliderTrack({ unstyled = false, className, children, ...props }: SliderTrackProps) {
  const styled = !unstyled;
  return (
    <UISliderControl className={styled ? cn("ui-slider__control") : undefined}>
      <UISliderTrack {...props} className={styled ? cn("ui-slider__track", className) : className}>
        <UISliderIndicator className={styled ? cn("ui-slider__indicator") : undefined} />
        {children}
      </UISliderTrack>
    </UISliderControl>
  );
}

export function SliderThumb({ unstyled = false, className, ...props }: SliderThumbProps) {
  const styled = !unstyled;
  return (
    <UISliderThumb {...props} className={styled ? cn("ui-slider__thumb", className) : className} />
  );
}
