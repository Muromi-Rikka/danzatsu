import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";

@Component({
  selector: "dz-table-test",
  imports: [
    Table,
    TableBody,
    TableCaption,
    TableCell,
    TableFooter,
    TableHead,
    TableHeader,
    TableRow,
  ],
  template: `
    <dz-table [unstyled]="unstyled()" [className]="rootClass()">
      @if (caption()) {
        <caption dz-table-caption>
          Total
        </caption>
      }
      <thead dz-table-header>
        <tr dz-table-row>
          <th dz-table-head>Name</th>
        </tr>
      </thead>
      <tbody dz-table-body>
        <tr dz-table-row [data-state]="state()">
          <td dz-table-cell>Ada</td>
        </tr>
        <tr dz-table-row data-state="selected">
          <td dz-table-cell>Grace</td>
        </tr>
      </tbody>
      @if (footer()) {
        <tfoot dz-table-footer>
          <tr dz-table-row>
            <td dz-table-cell>3</td>
          </tr>
        </tfoot>
      }
    </dz-table>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly caption = input(false);
  readonly footer = input(false);
  readonly state = input("selected");
}

describe("Table", () => {
  it("renders a table inside its scroll container", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const table = element.querySelector("table") as HTMLElement;
    expect(table.className).toBe("ui-table");
    expect(table.parentElement?.className).toBe("ui-table__container");
    expect(element.querySelector("th")?.className).toBe("ui-table__head");
    expect(element.querySelector("td")?.className).toBe("ui-table__cell");
    expect(element.querySelector("thead tr")?.className).toBe("ui-table__row");
    expect(element.querySelector("tbody tr")?.getAttribute("data-state")).toBe("selected");
    expect(element.querySelectorAll("tbody tr")[1]?.getAttribute("data-state")).toBe("selected");
  });

  it("renders footer and caption parts", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("caption", true);
    fixture.componentRef.setInput("footer", true);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".ui-table__footer")).not.toBeNull();
    expect(element.querySelector(".ui-table__caption")).not.toBeNull();
  });

  it("drops every ui- class when unstyled", () => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    const fixture = TestBed.createComponent(TestHost);
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("rootClass", "own");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const table = element.querySelector("table") as HTMLElement;
    expect(table.className).toBe("own");
    expect((element.firstElementChild as HTMLElement).className).toBe("");
  });
});
