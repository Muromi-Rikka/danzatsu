import { defineComponent, h, type PropType, type VNode } from "vue";
import {
  Slider as UISlider,
  SliderControl as UISliderControl,
  SliderIndicator as UISliderIndicator,
  SliderThumb as UISliderThumb,
  SliderTrack as UISliderTrack,
} from "@ui-sdk/vue/slider";
import type { NumberFormat, SliderController } from "@ui-sdk/vue/slider";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/slider/slider.css";

export interface SliderProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  value?: number | number[];
  defaultValue?: number | number[];
  onValueChange?: (value: number | number[], details: unknown) => unknown;
  onValueCommit?: (value: number | number[], details: unknown) => unknown;
  min?: number;
  max?: number;
  step?: number;
  largeStep?: number;
  minStepsBetweenThumbs?: number;
  orientation?: "horizontal" | "vertical";
  disabled?: boolean;
  readOnly?: boolean;
  required?: boolean;
  name?: string;
  form?: string;
  format?: NumberFormat;
  locale?: string;
  debug?: boolean;
  controller?: SliderController;
  children?: VNode | string | number | null;
}

export interface SliderTrackProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the track's base class, never replaced. */
  className?: string;
  children?: VNode | string | number | null;
}

export interface SliderThumbProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  /** Which value the thumb shows, from 0. */
  index?: number;
  children?: VNode | string | number | null;
}

/**
 * shadcn-shaped slider on the ui-sdk primitive. The track part owns the press
 * area, the rail and the filled indicator; thumbs carry the native range
 * input that takes focus and the arrow keys.
 */
export const Slider = defineComponent({
  name: "Slider",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    value: { type: [Number, Array] as PropType<number | number[]>, default: undefined },
    defaultValue: { type: [Number, Array] as PropType<number | number[]>, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: number | number[], details: unknown) => unknown>,
      default: undefined,
    },
    onValueCommit: {
      type: Function as PropType<(value: number | number[], details: unknown) => unknown>,
      default: undefined,
    },
    min: { type: Number, default: undefined },
    max: { type: Number, default: undefined },
    step: { type: Number, default: undefined },
    largeStep: { type: Number, default: undefined },
    minStepsBetweenThumbs: { type: Number, default: undefined },
    orientation: { type: String as PropType<"horizontal" | "vertical">, default: undefined },
    disabled: { type: Boolean, default: undefined },
    readOnly: { type: Boolean, default: undefined },
    required: { type: Boolean, default: undefined },
    name: { type: String, default: undefined },
    form: { type: String, default: undefined },
    format: { type: [Object, Function] as PropType<NumberFormat>, default: undefined },
    locale: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<SliderController>, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UISlider,
        {
          ...rest,
          value: props.value,
          defaultValue: props.defaultValue,
          onValueChange: props.onValueChange,
          onValueCommit: props.onValueCommit,
          min: props.min,
          max: props.max,
          step: props.step,
          largeStep: props.largeStep,
          minStepsBetweenThumbs: props.minStepsBetweenThumbs,
          orientation: props.orientation,
          disabled: props.disabled,
          readOnly: props.readOnly,
          required: props.required,
          name: props.name,
          form: props.form,
          format: props.format,
          locale: props.locale,
          debug: props.debug,
          controller: props.controller,
          class: styled
            ? cn("ui-slider", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});

export const SliderTrack = defineComponent({
  name: "SliderTrack",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UISliderControl,
        { class: styled ? cn("ui-slider__control") : undefined },
        {
          default: () =>
            h(
              UISliderTrack,
              {
                ...rest,
                class: styled
                  ? cn("ui-slider__track", props.className, attrClass as string | undefined)
                  : cn(props.className, attrClass as string | undefined),
              },
              {
                default: () => [
                  h(UISliderIndicator, {
                    class: styled ? cn("ui-slider__indicator") : undefined,
                  }),
                  slots.default?.(),
                ],
              },
            ),
        },
      );
    };
  },
});

export const SliderThumb = defineComponent({
  name: "SliderThumb",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    index: { type: Number, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      return h(
        UISliderThumb,
        {
          ...rest,
          index: props.index,
          class: styled
            ? cn("ui-slider__thumb", props.className, attrClass as string | undefined)
            : cn(props.className, attrClass as string | undefined),
        },
        slots,
      );
    };
  },
});
