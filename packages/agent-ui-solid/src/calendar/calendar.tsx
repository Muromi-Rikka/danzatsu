"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { Calendar as UICalendar, CalendarDay as UICalendarDay } from "@ui-sdk/solid/calendar";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/calendar/calendar.css";

export type { CalendarValue } from "@ui-sdk/solid/calendar";

type UICalendarProps = Parameters<typeof UICalendar>[0];

export interface CalendarProps extends Omit<UICalendarProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

/** shadcn-shaped calendar on the ui-sdk solid calendar behavior. */
export function Calendar(props: CalendarProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICalendar {...rest} class={props.unstyled ? props.class : cn("ui-calendar", props.class)} />
  );
}

type UIDayProps = Parameters<typeof UICalendarDay>[0];

export interface CalendarDayProps extends Omit<UIDayProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

/**
 * One date cell in `CalendarGrid`. ui-sdk's day part is a focusable
 * `gridcell` (`CalendarDay`), not a separate day button.
 */
export function CalendarDay(props: CalendarDayProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICalendarDay
      {...rest}
      class={props.unstyled ? props.class : cn("ui-calendar__day", props.class)}
    />
  );
}
