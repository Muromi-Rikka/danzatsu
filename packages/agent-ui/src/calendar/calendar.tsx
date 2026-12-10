"use client";

import type { ComponentProps, ReactNode } from "react";
import { Calendar as UICalendar, CalendarDay as UICalendarDay } from "@ui-sdk/react/calendar";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/calendar/calendar.css";

export type { CalendarValue } from "@ui-sdk/react/calendar";

export interface CalendarProps extends Omit<
  ComponentProps<typeof UICalendar>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/** shadcn-shaped calendar on the ui-sdk calendar behavior. */
export function Calendar({ unstyled = false, className, ...props }: CalendarProps) {
  return <UICalendar {...props} className={unstyled ? className : cn("ui-calendar", className)} />;
}

export interface CalendarDayProps extends Omit<
  ComponentProps<typeof UICalendarDay>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/**
 * One date cell in `CalendarGrid`. ui-sdk's day part is a focusable
 * `gridcell` (`CalendarDay`), not a separate day button.
 */
export function CalendarDay({ unstyled = false, className, ...props }: CalendarDayProps) {
  return (
    <UICalendarDay
      {...props}
      className={unstyled ? className : cn("ui-calendar__day", className)}
    />
  );
}
