import { defineComponent, h, type PropType } from "vue";
import {
  Progress as UIProgress,
  ProgressIndicator as UIProgressIndicator,
  ProgressTrack as UIProgressTrack,
  ProgressValue as UIProgressValue,
} from "@ui-sdk/vue/progress";
import type { NumberFormat } from "@ui-sdk/core/progress";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/progress/progress.css";

type GaugeLabelDetails = {
  formatted: string;
  percent: number | null;
  min: number;
  max: number;
};

export interface ProgressProps {
  value?: number | null;
  min?: number;
  max?: number;
  format?: NumberFormat;
  locale?: string;
  getValueLabel?: (value: number | null, details: GaugeLabelDetails) => string;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
}

export interface ProgressTrackProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
}

export interface ProgressIndicatorProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
}

export interface ProgressValueProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
}

/**
 * shadcn-shaped progress on the ui-sdk progressbar. The indicator's width
 * comes from ui-sdk; the root keeps the accessible value up to date.
 */
export const Progress = defineComponent({
  name: "Progress",
  inheritAttrs: false,
  props: {
    value: { type: Number as PropType<number | null>, default: undefined },
    min: { type: Number, default: undefined },
    max: { type: Number, default: undefined },
    format: { type: Object as PropType<NumberFormat>, default: undefined },
    locale: { type: String, default: undefined },
    getValueLabel: {
      type: Function as PropType<ProgressProps["getValueLabel"]>,
      default: undefined,
    },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const classValue = styled
        ? cn("ui-progress", props.className, attrClass as string | undefined)
        : cn(props.className, attrClass as string | undefined);
      return h(
        UIProgress,
        {
          ...rest,
          value: props.value,
          min: props.min,
          max: props.max,
          format: props.format,
          locale: props.locale,
          getValueLabel: props.getValueLabel,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export const ProgressTrack = defineComponent({
  name: "ProgressTrack",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const classValue = styled
        ? cn("ui-progress__track", props.className, attrClass as string | undefined)
        : cn(props.className, attrClass as string | undefined);
      return h(UIProgressTrack, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export const ProgressIndicator = defineComponent({
  name: "ProgressIndicator",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const classValue = styled
        ? cn("ui-progress__indicator", props.className, attrClass as string | undefined)
        : cn(props.className, attrClass as string | undefined);
      return h(UIProgressIndicator, { ...rest, class: classValue || undefined }, slots);
    };
  },
});

export const ProgressValue = defineComponent({
  name: "ProgressValue",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const styled = !props.unstyled;
      const classValue = styled
        ? cn("ui-progress__value", props.className, attrClass as string | undefined)
        : cn(props.className, attrClass as string | undefined);
      return h(UIProgressValue, { ...rest, class: classValue || undefined }, slots);
    };
  },
});
