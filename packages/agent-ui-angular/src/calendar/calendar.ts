import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Calendar as UiCalendar,
  CalendarDay as UiCalendarDay,
  CalendarGrid as UiCalendarGrid,
  CalendarHeading as UiCalendarHeading,
  CalendarNext as UiCalendarNext,
  CalendarPrevious as UiCalendarPrevious,
} from "@ui-sdk/angular/calendar";
import type { CalendarOptions, CalendarValue } from "@ui-sdk/angular/calendar";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/calendar/calendar.css";

export type { CalendarValue } from "@ui-sdk/angular/calendar";

export interface CalendarProps {
  /** Logs every state change with its reason to the console, in development builds. */
  debug?: boolean;
  /** How many dates it selects: one, any number, or a range from a start to an end. */
  mode?: CalendarOptions["mode"];
  /** The selected value: an ISO date, a list of them, or `[start, end]`. */
  value?: CalendarValue;
  /** The value it starts with, when uncontrolled. */
  defaultValue?: CalendarValue;
  /** The first month shown, like `"2026-10"`. */
  month?: string;
  /** The first month it shows, when uncontrolled. */
  defaultMonth?: string;
  /** The earliest date that can be picked. */
  min?: string;
  /** The latest date that can be picked. */
  max?: string;
  /** Dates that can't be picked, like booked days, as data. */
  unavailable?: CalendarOptions["unavailable"];
  /** Whether nothing can be picked or focused. */
  disabled?: boolean;
  /** Whether dates can be focused but not picked. */
  readOnly?: boolean;
  /** Whether pressing the selected date again clears it, in `"single"` mode. */
  deselectable?: boolean;
  /** How many months show side by side, each in its own grid. */
  months?: number;
  /** Whether Previous, Next and keys turn one month, or all the months shown. */
  pageBy?: CalendarOptions["pageBy"];
  /** The language of the names and labels. */
  locale?: string;
  /** The first day of the week, 0 for Sunday. */
  weekStartsOn?: number;
  /** How weekday headers are written. */
  weekdayFormat?: CalendarOptions["weekdayFormat"];
  /** How month names are written, in the heading and the month select. */
  monthFormat?: CalendarOptions["monthFormat"];
  /** Whether every month shows six weeks, so the calendar doesn't change height. */
  fixedWeeks?: boolean;
  /** Whether the days of the months before and after show at the edges. */
  showOutsideDays?: boolean;
  /** Today's date, for `aria-current` and the starting month. */
  today?: string;
  /** The time zone that says what day today is. */
  timeZone?: string;
  /** The fewest days a range can span, counting both ends. */
  minDays?: number;
  /** The most days a range can span, counting both ends. */
  maxDays?: number;
  /** Whether a range may hold unavailable dates, like a stay over a booked night. */
  allowUnavailable?: boolean;
  /** Drives it from anywhere. Create one with `createCalendarController()`. */
  controller?: CalendarOptions["controller"];
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  /** The accessible name of the calendar. */
  ariaLabel?: string;
  onValueChange?: (value: CalendarValue) => void;
  onBeforeValueChange?: (change: unknown) => void;
  onMonthChange?: (month: string) => void;
  onBeforeMonthChange?: (change: unknown) => void;
  onFocusedChange?: (date: string) => void;
  onBeforeFocusedChange?: (change: unknown) => void;
  onAnchorChange?: (date: string | null) => void;
  onBeforeAnchorChange?: (change: unknown) => void;
}

/** shadcn-shaped calendar on the ui-sdk calendar behavior. */
@Component({
  selector: "dz-calendar",
  imports: [UiCalendar, UiCalendarGrid, UiCalendarHeading, UiCalendarNext, UiCalendarPrevious],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiCalendar
      [attr.class]="rootClass()"
      [attr.aria-label]="ariaLabel() ?? null"
      [debug]="debug()"
      [mode]="mode()"
      [value]="value()"
      [defaultValue]="defaultValue()"
      [month]="month()"
      [defaultMonth]="defaultMonth()"
      [min]="min()"
      [max]="max()"
      [unavailable]="unavailable()"
      [disabled]="disabled()"
      [readOnly]="readOnly()"
      [deselectable]="deselectable()"
      [months]="months()"
      [pageBy]="pageBy()"
      [locale]="locale()"
      [weekStartsOn]="weekStartsOn()"
      [weekdayFormat]="weekdayFormat()"
      [monthFormat]="monthFormat()"
      [fixedWeeks]="fixedWeeks()"
      [showOutsideDays]="showOutsideDays()"
      [today]="today()"
      [timeZone]="timeZone()"
      [minDays]="minDays()"
      [maxDays]="maxDays()"
      [allowUnavailable]="allowUnavailable()"
      [controller]="controller()"
      (valueChange)="onValueChange.emit($event)"
      (beforeValueChange)="onBeforeValueChange.emit($event)"
      (monthChange)="onMonthChange.emit($event)"
      (beforeMonthChange)="onBeforeMonthChange.emit($event)"
      (focusedChange)="onFocusedChange.emit($event)"
      (beforeFocusedChange)="onBeforeFocusedChange.emit($event)"
      (anchorChange)="onAnchorChange.emit($event)"
      (beforeAnchorChange)="onBeforeAnchorChange.emit($event)"
    >
      <div>
        <button uiCalendarPrevious type="button"></button>
        <h2 uiCalendarHeading></h2>
        <button uiCalendarNext type="button"></button>
      </div>
      @for (offset of monthOffsets(); track offset) {
        <table uiCalendarGrid [offset]="offset"></table>
      }
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Calendar {
  readonly debug = input<boolean>();
  readonly mode = input<CalendarOptions["mode"]>();
  readonly value = input<CalendarValue>();
  readonly defaultValue = input<CalendarValue>();
  readonly month = input<string>();
  readonly defaultMonth = input<string>();
  readonly min = input<string>();
  readonly max = input<string>();
  readonly unavailable = input<CalendarOptions["unavailable"]>();
  readonly disabled = input<boolean>();
  readonly readOnly = input<boolean>();
  readonly deselectable = input<boolean>();
  readonly months = input<number>();
  readonly pageBy = input<CalendarOptions["pageBy"]>();
  readonly locale = input<string>();
  readonly weekStartsOn = input<number>();
  readonly weekdayFormat = input<CalendarOptions["weekdayFormat"]>();
  readonly monthFormat = input<CalendarOptions["monthFormat"]>();
  readonly fixedWeeks = input<boolean>();
  readonly showOutsideDays = input<boolean>();
  readonly today = input<string>();
  readonly timeZone = input<string>();
  readonly minDays = input<number>();
  readonly maxDays = input<number>();
  readonly allowUnavailable = input<boolean>();
  readonly controller = input<CalendarOptions["controller"]>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });
  readonly onValueChange = output<CalendarValue>();
  readonly onBeforeValueChange = output<unknown>();
  readonly onMonthChange = output<string>();
  readonly onBeforeMonthChange = output<unknown>();
  readonly onFocusedChange = output<string>();
  readonly onBeforeFocusedChange = output<unknown>();
  readonly onAnchorChange = output<string | null>();
  readonly onBeforeAnchorChange = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-calendar", this.className()),
  );
  protected readonly monthOffsets = computed(() =>
    Array.from({ length: Math.max(1, Math.floor(this.months() ?? 1) || 1) }, (_, offset) => offset),
  );
}

export interface CalendarDayProps {
  /** Its ISO date, like `"2026-10-27"`. */
  value: string;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * One date cell in `CalendarGrid`. ui-sdk's day part is a focusable
 * `gridcell` (`CalendarDay`), not a separate day button.
 */
@Component({
  selector: "dz-calendar-day",
  imports: [UiCalendarDay],
  styles: [":where(:host) { display: contents; }"],
  template: `<td uiCalendarDay [value]="value()" [attr.class]="rootClass()"><ng-content /></td>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarDay {
  readonly value = input.required<string>();
  readonly unstyled = input(false);
  readonly className = input("");

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-calendar__day", this.className()),
  );
}
