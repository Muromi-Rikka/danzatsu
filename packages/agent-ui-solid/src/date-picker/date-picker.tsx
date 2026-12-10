"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { DatePicker as UIDatePicker } from "@ui-sdk/solid/date-picker";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/date-picker/date-picker.css";
import "@danzatsu/agent-ui-core/css/calendar/calendar.css";

export type { CalendarValue } from "@ui-sdk/solid/calendar";

type UIDatePickerProps = Parameters<typeof UIDatePicker>[0];

export interface DatePickerProps extends Omit<UIDatePickerProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

/** The shadcn-shaped date picker on the ui-sdk solid date-picker behavior. */
export function DatePicker(props: DatePickerProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIDatePicker
      {...rest}
      class={props.unstyled ? props.class : cn("ui-date-picker", props.class)}
    />
  );
}
