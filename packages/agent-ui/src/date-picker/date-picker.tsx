"use client";

import type { ComponentProps, ReactNode } from "react";
import { DatePicker as UIDatePicker } from "@ui-sdk/react/date-picker";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/date-picker/date-picker.css";
import "@danzatsu/agent-ui-core/css/calendar/calendar.css";

export type { CalendarValue } from "@ui-sdk/react/calendar";

export interface DatePickerProps extends Omit<
  ComponentProps<typeof UIDatePicker>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/** The shadcn-shaped date picker on the ui-sdk date-picker behavior. */
export function DatePicker({ unstyled = false, className, ...props }: DatePickerProps) {
  return (
    <UIDatePicker {...props} className={unstyled ? className : cn("ui-date-picker", className)} />
  );
}
