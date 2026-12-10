"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Slider as UISlider,
  SliderControl as UISliderControl,
  SliderIndicator as UISliderIndicator,
  SliderThumb as UISliderThumb,
  SliderTrack as UISliderTrack,
} from "@ui-sdk/solid/slider";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/slider/slider.css";

type UISliderProps = Parameters<typeof UISlider>[0];
type UISliderTrackProps = Parameters<typeof UISliderTrack>[0];
type UISliderThumbProps = Parameters<typeof UISliderThumb>[0];

export interface SliderProps extends Omit<UISliderProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface SliderTrackProps extends Omit<UISliderTrackProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the track's base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

export interface SliderThumbProps extends Omit<UISliderThumbProps, "class" | "children"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

/**
 * shadcn-shaped slider on the ui-sdk primitive. The track part owns the press
 * area, the rail and the filled indicator; thumbs carry the native range
 * input that takes focus and the arrow keys.
 */
export function Slider(props: SliderProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  const styled = () => !props.unstyled;
  return <UISlider {...rest} class={styled() ? cn("ui-slider", props.class) : props.class} />;
}

export function SliderTrack(props: SliderTrackProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "children");
  const styled = () => !props.unstyled;
  return (
    <UISliderControl class={styled() ? cn("ui-slider__control") : undefined}>
      <UISliderTrack {...rest} class={styled() ? cn("ui-slider__track", props.class) : props.class}>
        <UISliderIndicator class={styled() ? cn("ui-slider__indicator") : undefined} />
        {() => props.children}
      </UISliderTrack>
    </UISliderControl>
  );
}

export function SliderThumb(props: SliderThumbProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "children");
  const styled = () => !props.unstyled;
  return (
    <UISliderThumb {...rest} class={styled() ? cn("ui-slider__thumb", props.class) : props.class} />
  );
}
