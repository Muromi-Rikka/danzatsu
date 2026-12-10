import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import { DatePicker as UiDatePicker } from "@ui-sdk/angular/date-picker";
import type { DatePickerOptions, DatePickerValue } from "@ui-sdk/angular/date-picker";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/date-picker/date-picker.css";
import "@danzatsu/agent-ui-core/css/calendar/calendar.css";

export type { CalendarValue } from "@ui-sdk/angular/calendar";

export interface DatePickerProps {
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
  presentation?: DatePickerOptions["presentation"];
  dismissible?: boolean;
  name?: string;
  startName?: string;
  endName?: string;
  container?: DatePickerOptions["container"];
  form?: string;
  required?: boolean;
  controller?: unknown;
  debug?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-date-picker",
  imports: [UiDatePicker],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiDatePicker
      [attr.class]="rootClass()"
      [attr.aria-label]="ariaLabel() ?? null"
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
      [open]="open()"
      [defaultOpen]="defaultOpen()"
      [closeOnSelect]="closeOnSelect()"
      [presentation]="presentation()"
      [name]="name()"
      [startName]="startName()"
      [endName]="endName()"
      [container]="container()"
      [form]="form()"
      [required]="required()"
      [controller]="controller()"
      [debug]="debug()"
      [dismissible]="dismissible()"
      (valueChange)="onValueChange.emit($event)"
      (beforeValueChange)="onBeforeValueChange.emit($event)"
      (monthChange)="onMonthChange.emit($event)"
      (beforeMonthChange)="onBeforeMonthChange.emit($event)"
      (openChange)="onOpenChange.emit($event)"
      (beforeOpenChange)="onBeforeOpenChange.emit($event)"
      (openChangeComplete)="onOpenChangeComplete.emit($event)"
      (dismissAttempt)="onDismissAttempt.emit($event)"
    ></div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DatePicker {
  readonly mode = input<DatePickerOptions["mode"]>();
  readonly value = input<DatePickerValue>();
  readonly defaultValue = input<DatePickerValue>();
  readonly month = input<string>();
  readonly defaultMonth = input<string>();
  readonly min = input<string>();
  readonly max = input<string>();
  readonly unavailable = input<DatePickerOptions["unavailable"]>();
  readonly disabled = input(false);
  readonly readOnly = input(false);
  readonly months = input<number>();
  readonly pageBy = input<DatePickerOptions["pageBy"]>();
  readonly locale = input<string>();
  readonly weekStartsOn = input<number>();
  readonly weekdayFormat = input<DatePickerOptions["weekdayFormat"]>();
  readonly monthFormat = input<DatePickerOptions["monthFormat"]>();
  readonly fixedWeeks = input<boolean>();
  readonly showOutsideDays = input<boolean>();
  readonly today = input<string>();
  readonly timeZone = input<string>();
  readonly minDays = input<number>();
  readonly maxDays = input<number>();
  readonly allowUnavailable = input<boolean>();
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly closeOnSelect = input<boolean>();
  readonly presentation = input<DatePickerOptions["presentation"]>();
  readonly dismissible = input<boolean>();
  readonly name = input<string>();
  readonly startName = input<string>();
  readonly endName = input<string>();
  readonly container = input<DatePickerOptions["container"]>();
  readonly form = input<string>();
  readonly required = input<boolean>();
  readonly controller = input<any>();
  readonly debug = input<boolean>();
  readonly ariaLabel = input<string>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onValueChange = output<DatePickerValue>();
  readonly onBeforeValueChange = output<unknown>();
  readonly onMonthChange = output<string>();
  readonly onBeforeMonthChange = output<unknown>();
  readonly onOpenChange = output<boolean>();
  readonly onBeforeOpenChange = output<unknown>();
  readonly onOpenChangeComplete = output<boolean>();
  readonly onDismissAttempt = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-date-picker", this.className()),
  );
}
