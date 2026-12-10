import { defineComponent, h, type PropType } from "vue";
import { Calendar as UICalendar, CalendarDay as UICalendarDay } from "@ui-sdk/vue/calendar";
import type { CalendarOptions, CalendarValue } from "@ui-sdk/vue/calendar";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/calendar/calendar.css";

export type { CalendarValue } from "@ui-sdk/vue/calendar";

export interface CalendarProps {
  unstyled?: boolean;
  className?: string;
  debug?: boolean;
  mode?: CalendarOptions["mode"];
  value?: CalendarValue;
  defaultValue?: CalendarValue;
  month?: string;
  defaultMonth?: string;
  min?: string;
  max?: string;
  unavailable?: CalendarOptions["unavailable"];
  disabled?: boolean;
  readOnly?: boolean;
  deselectable?: boolean;
  months?: number;
  pageBy?: CalendarOptions["pageBy"];
  locale?: string;
  weekStartsOn?: number;
  weekdayFormat?: CalendarOptions["weekdayFormat"];
  monthFormat?: CalendarOptions["monthFormat"];
  fixedWeeks?: boolean;
  showOutsideDays?: boolean;
  today?: string;
  timeZone?: string;
  minDays?: number;
  maxDays?: number;
  allowUnavailable?: boolean;
  controller?: CalendarOptions["controller"];
  onValueChange?: (value: CalendarValue, details?: unknown) => unknown;
  onMonthChange?: (month: string, details?: unknown) => unknown;
  onFocusedChange?: (date: string, details?: unknown) => unknown;
  onAnchorChange?: (date: string | null, details?: unknown) => unknown;
}

/** shadcn-shaped calendar on the ui-sdk calendar behavior. */
export const Calendar = defineComponent({
  name: "Calendar",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    debug: { type: Boolean, default: undefined },
    mode: { type: String as PropType<CalendarOptions["mode"]>, default: undefined },
    value: { type: [String, Array, Object] as PropType<CalendarValue>, default: undefined },
    defaultValue: { type: [String, Array, Object] as PropType<CalendarValue>, default: undefined },
    month: { type: String, default: undefined },
    defaultMonth: { type: String, default: undefined },
    min: { type: String, default: undefined },
    max: { type: String, default: undefined },
    unavailable: { type: Object as PropType<CalendarOptions["unavailable"]>, default: undefined },
    disabled: { type: Boolean, default: undefined },
    readOnly: { type: Boolean, default: undefined },
    deselectable: { type: Boolean, default: undefined },
    months: { type: Number, default: undefined },
    pageBy: { type: String as PropType<CalendarOptions["pageBy"]>, default: undefined },
    locale: { type: String, default: undefined },
    weekStartsOn: { type: Number, default: undefined },
    weekdayFormat: {
      type: String as PropType<CalendarOptions["weekdayFormat"]>,
      default: undefined,
    },
    monthFormat: { type: String as PropType<CalendarOptions["monthFormat"]>, default: undefined },
    fixedWeeks: { type: Boolean, default: undefined },
    showOutsideDays: { type: Boolean, default: undefined },
    today: { type: String, default: undefined },
    timeZone: { type: String, default: undefined },
    minDays: { type: Number, default: undefined },
    maxDays: { type: Number, default: undefined },
    allowUnavailable: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<CalendarOptions["controller"]>, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: CalendarValue, details?: unknown) => unknown>,
      default: undefined,
    },
    onMonthChange: {
      type: Function as PropType<(month: string, details?: unknown) => unknown>,
      default: undefined,
    },
    onFocusedChange: {
      type: Function as PropType<(date: string, details?: unknown) => unknown>,
      default: undefined,
    },
    onAnchorChange: {
      type: Function as PropType<(date: string | null, details?: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-calendar", props.className, attrClass as string | undefined);
      return h(
        UICalendar,
        {
          ...rest,
          debug: props.debug,
          mode: props.mode,
          value: props.value,
          defaultValue: props.defaultValue,
          month: props.month,
          defaultMonth: props.defaultMonth,
          min: props.min,
          max: props.max,
          unavailable: props.unavailable,
          disabled: props.disabled,
          readOnly: props.readOnly,
          deselectable: props.deselectable,
          months: props.months,
          pageBy: props.pageBy,
          locale: props.locale,
          weekStartsOn: props.weekStartsOn,
          weekdayFormat: props.weekdayFormat,
          monthFormat: props.monthFormat,
          fixedWeeks: props.fixedWeeks,
          showOutsideDays: props.showOutsideDays,
          today: props.today,
          timeZone: props.timeZone,
          minDays: props.minDays,
          maxDays: props.maxDays,
          allowUnavailable: props.allowUnavailable,
          controller: props.controller,
          onValueChange: props.onValueChange,
          onMonthChange: props.onMonthChange,
          onFocusedChange: props.onFocusedChange,
          onAnchorChange: props.onAnchorChange,
          class: classValue || undefined,
        },
        slots,
      );
    };
  },
});

export interface CalendarDayProps {
  value: string;
  unstyled?: boolean;
  className?: string;
}

/**
 * One date cell in `CalendarGrid`. ui-sdk's day part is a focusable
 * `gridcell` (`CalendarDay`), not a separate day button.
 */
export const CalendarDay = defineComponent({
  name: "CalendarDay",
  inheritAttrs: false,
  props: {
    value: { type: String, required: true },
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-calendar__day", props.className, attrClass as string | undefined);
      return h(
        UICalendarDay,
        { ...rest, value: props.value, class: classValue || undefined },
        slots,
      );
    };
  },
});
