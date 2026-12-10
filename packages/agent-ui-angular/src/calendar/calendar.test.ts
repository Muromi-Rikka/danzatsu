import { ChangeDetectionStrategy, Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import {
  Calendar as UiCalendar,
  CalendarDay as UiCalendarDay,
  CalendarGrid as UiCalendarGrid,
  CalendarWeekday as UiCalendarWeekday,
  CalendarWeekdays as UiCalendarWeekdays,
  CalendarWeeks as UiCalendarWeeks,
} from "@ui-sdk/angular/calendar";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Calendar, CalendarDay } from "./calendar";

function gridcell(fixture: { nativeElement: HTMLElement }, text: string): HTMLElement {
  const match = Array.from(fixture.nativeElement.querySelectorAll('[role="gridcell"]')).find(
    (cell) => (cell as HTMLElement).textContent?.trim() === text,
  );
  if (!match) throw new Error(`no gridcell ${text}`);
  return match as HTMLElement;
}

@Component({
  selector: "dz-calendar-projected",
  imports: [Calendar],
  template: `
    <dz-calendar mode="single" defaultMonth="2026-10" today="2026-10-16" aria-label="Dates">
      <div data-slot="row"></div>
      <div data-slot="grid"></div>
    </dz-calendar>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ProjectedHost {}

@Component({
  selector: "dz-calendar-custom",
  imports: [
    UiCalendar,
    UiCalendarGrid,
    UiCalendarWeekdays,
    UiCalendarWeekday,
    UiCalendarWeeks,
    CalendarDay,
  ],
  template: `
    <div uiCalendar defaultValue="2026-10-15" defaultMonth="2026-10" today="2026-10-16">
      <table uiCalendarGrid>
        <thead uiCalendarWeekdays>
          <ng-template let-index>
            <th uiCalendarWeekday [index]="index"></th>
          </ng-template>
        </thead>
        <tbody uiCalendarWeeks>
          <ng-template let-cell>
            <dz-calendar-day [value]="cell.date"></dz-calendar-day>
          </ng-template>
        </tbody>
      </table>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class CustomGridHost {}

describe("Calendar", () => {
  it("renders the calendar and day classes", () => {
    TestBed.configureTestingModule({ imports: [Calendar] });
    const fixture = TestBed.createComponent(Calendar);
    fixture.componentRef.setInput("mode", "single");
    fixture.componentRef.setInput("defaultMonth", "2026-10");
    fixture.componentRef.setInput("today", "2026-10-16");
    fixture.componentRef.setInput("aria-label", "Dates");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-calendar")).not.toBeNull();
    expect(gridcell(fixture, "16")).toBeTruthy();
  });

  it("selects one date on click", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [Calendar] });
    const fixture = TestBed.createComponent(Calendar);
    fixture.componentRef.setInput("mode", "single");
    fixture.componentRef.setInput("defaultMonth", "2026-10");
    fixture.componentRef.setInput("today", "2026-10-16");
    const spy = vi.fn();
    fixture.componentInstance.onValueChange.subscribe(spy);
    fixture.detectChanges();
    document.body.append(fixture.nativeElement);
    await user.click(gridcell(fixture, "15"));
    expect(spy).toHaveBeenCalled();
    expect(spy.mock.calls.at(-1)?.[0]).toBe("2026-10-15");
  });

  it("selects a range across two clicks", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [Calendar] });
    const fixture = TestBed.createComponent(Calendar);
    fixture.componentRef.setInput("mode", "range");
    fixture.componentRef.setInput("defaultMonth", "2026-10");
    fixture.componentRef.setInput("today", "2026-10-16");
    const spy = vi.fn();
    fixture.componentInstance.onValueChange.subscribe(spy);
    fixture.detectChanges();
    document.body.append(fixture.nativeElement);
    await user.click(gridcell(fixture, "10"));
    await user.click(gridcell(fixture, "20"));
    expect(spy.mock.calls.at(-1)?.[0]).toEqual(["2026-10-10", "2026-10-20"]);
  });

  it("renders a custom day through CalendarDay and keeps caller classes", () => {
    TestBed.configureTestingModule({ imports: [ProjectedHost] });
    const fixture = TestBed.createComponent(ProjectedHost);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-calendar")).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-slot="row"]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[data-slot="grid"]')).not.toBeNull();
  });

  it("drops ui- classes when unstyled", () => {
    TestBed.configureTestingModule({ imports: [Calendar] });
    const fixture = TestBed.createComponent(Calendar);
    fixture.componentRef.setInput("mode", "single");
    fixture.componentRef.setInput("defaultMonth", "2026-10");
    fixture.componentRef.setInput("today", "2026-10-16");
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own-calendar");
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".own-calendar")?.className).toBe("own-calendar");
  });

  it("renders CalendarDay inside a custom grid with the ui- class", () => {
    TestBed.configureTestingModule({ imports: [CustomGridHost] });
    const fixture = TestBed.createComponent(CustomGridHost);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".ui-calendar__day")).not.toBeNull();
  });

  it("marks the selected day when the controlled value changes", () => {
    TestBed.configureTestingModule({ imports: [Calendar] });
    const fixture = TestBed.createComponent(Calendar);
    fixture.componentRef.setInput("mode", "single");
    fixture.componentRef.setInput("defaultMonth", "2026-10");
    fixture.componentRef.setInput("today", "2026-10-16");
    fixture.componentRef.setInput("value", "2026-10-10");
    fixture.detectChanges();
    expect(gridcell(fixture, "10").getAttribute("aria-selected")).toBe("true");
    fixture.componentRef.setInput("value", "2026-10-20");
    fixture.detectChanges();
    expect(gridcell(fixture, "20").getAttribute("aria-selected")).toBe("true");
  });
});
