import { defineComponent, h, type PropType } from "vue";
import { DatePicker as UIDatePicker } from "@ui-sdk/vue/date-picker";
import type { DatePickerOptions, DatePickerValue } from "@ui-sdk/vue/date-picker";
import type { CalendarValue } from "@ui-sdk/vue/calendar";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/date-picker/date-picker.css";
import "@danzatsu/agent-ui-core/css/calendar/calendar.css";

export type { CalendarValue } from "@ui-sdk/vue/calendar";

export interface DatePickerProps {
  unstyled?: boolean;
  className?: string;
  mode?: DatePickerOptions["mode"];
  value?: DatePickerValue;
  defaultValue?: DatePickerValue;
  month?: string;
  defaultMonth?: string;
  min?: string;
  max?: string;
  unavailable?: DatePickerOptions["unavailable"];
  disabled?: boolean;
  readOnly?: boolean;
  months?: number;
  pageBy?: DatePickerOptions["pageBy"];
  locale?: string;
  weekStartsOn?: number;
  weekdayFormat?: DatePickerOptions["weekdayFormat"];
  monthFormat?: DatePickerOptions["monthFormat"];
  fixedWeeks?: boolean;
  showOutsideDays?: boolean;
  today?: string;
  timeZone?: string;
  minDays?: number;
  maxDays?: number;
  allowUnavailable?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  closeOnSelect?: boolean;
  presentation?: "auto" | "popover" | "sheet";
  dismissible?: boolean;
  name?: string;
  startName?: string;
  endName?: string;
  container?: DatePickerOptions["container"];
  form?: string;
  required?: boolean;
  controller?: DatePickerOptions["controller"];
  debug?: boolean;
  onValueChange?: (value: DatePickerValue, details?: unknown) => unknown;
  onMonthChange?: (month: string, details?: unknown) => unknown;
  onOpenChange?: (open: boolean, details?: unknown) => unknown;
  onOpenChangeComplete?: (open: boolean) => unknown;
  onDismissAttempt?: (details?: unknown) => unknown;
}

/** The shadcn-shaped date picker on the ui-sdk date-picker behavior. */
export const DatePicker = defineComponent({
  name: "DatePicker",
  inheritAttrs: false,
  props: {
    unstyled: { type: Boolean, default: false },
    className: { type: String, default: undefined },
    mode: { type: String as PropType<DatePickerOptions["mode"]>, default: undefined },
    value: { type: [String, Array, Object] as PropType<DatePickerValue>, default: undefined },
    defaultValue: {
      type: [String, Array, Object] as PropType<DatePickerValue>,
      default: undefined,
    },
    month: { type: String, default: undefined },
    defaultMonth: { type: String, default: undefined },
    min: { type: String, default: undefined },
    max: { type: String, default: undefined },
    unavailable: { type: Object as PropType<DatePickerOptions["unavailable"]>, default: undefined },
    disabled: { type: Boolean, default: false },
    readOnly: { type: Boolean, default: false },
    months: { type: Number, default: undefined },
    pageBy: { type: String as PropType<DatePickerOptions["pageBy"]>, default: undefined },
    locale: { type: String, default: undefined },
    weekStartsOn: { type: Number, default: undefined },
    weekdayFormat: {
      type: String as PropType<DatePickerOptions["weekdayFormat"]>,
      default: undefined,
    },
    monthFormat: { type: String as PropType<DatePickerOptions["monthFormat"]>, default: undefined },
    fixedWeeks: { type: Boolean, default: undefined },
    showOutsideDays: { type: Boolean, default: undefined },
    today: { type: String, default: undefined },
    timeZone: { type: String, default: undefined },
    minDays: { type: Number, default: undefined },
    maxDays: { type: Number, default: undefined },
    allowUnavailable: { type: Boolean, default: undefined },
    open: { type: Boolean, default: undefined },
    defaultOpen: { type: Boolean, default: undefined },
    closeOnSelect: { type: Boolean, default: undefined },
    presentation: {
      type: String as PropType<"auto" | "popover" | "sheet">,
      default: undefined,
    },
    dismissible: { type: Boolean, default: undefined },
    name: { type: String, default: undefined },
    startName: { type: String, default: undefined },
    endName: { type: String, default: undefined },
    container: { type: Object as PropType<DatePickerOptions["container"]>, default: undefined },
    form: { type: String, default: undefined },
    required: { type: Boolean, default: undefined },
    controller: { type: Object as PropType<DatePickerOptions["controller"]>, default: undefined },
    debug: { type: Boolean, default: undefined },
    onValueChange: {
      type: Function as PropType<(value: DatePickerValue, details?: unknown) => unknown>,
      default: undefined,
    },
    onMonthChange: {
      type: Function as PropType<(month: string, details?: unknown) => unknown>,
      default: undefined,
    },
    onOpenChange: {
      type: Function as PropType<(open: boolean, details?: unknown) => unknown>,
      default: undefined,
    },
    onOpenChangeComplete: {
      type: Function as PropType<(open: boolean) => unknown>,
      default: undefined,
    },
    onDismissAttempt: {
      type: Function as PropType<(details?: unknown) => unknown>,
      default: undefined,
    },
  },
  setup(props, { slots, attrs }) {
    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = props.unstyled
        ? cn(props.className, attrClass as string | undefined)
        : cn("ui-date-picker", props.className, attrClass as string | undefined);
      const partProps: Record<string, unknown> = {
        ...rest,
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
        open: props.open,
        defaultOpen: props.defaultOpen,
        closeOnSelect: props.closeOnSelect,
        presentation: props.presentation,
        dismissible: props.dismissible,
        name: props.name,
        startName: props.startName,
        endName: props.endName,
        container: props.container,
        form: props.form,
        required: props.required,
        controller: props.controller,
        debug: props.debug,
        onValueChange: props.onValueChange,
        onMonthChange: props.onMonthChange,
        onOpenChange: props.onOpenChange,
        onOpenChangeComplete: props.onOpenChangeComplete,
        onDismissAttempt: props.onDismissAttempt,
        class: classValue || undefined,
      };
      return h(UIDatePicker, partProps as never, slots);
    };
  },
});
