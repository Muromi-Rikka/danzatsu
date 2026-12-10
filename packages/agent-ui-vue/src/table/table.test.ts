import { describe, expect, it } from "vitest";
import { h } from "vue";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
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

describe("Table", () => {
  it("renders a table inside its scroll container", () => {
    render(Table, {
      slots: {
        default: () => [
          h(TableHeader, null, {
            default: () =>
              h(TableRow, null, {
                default: () => h(TableHead, null, { default: () => "Name" }),
              }),
          }),
          h(TableBody, null, {
            default: () =>
              h(TableRow, null, {
                default: () => h(TableCell, null, { default: () => "Ada" }),
              }),
          }),
        ],
      },
    });
    const table = screen.getByRole("table");
    expect(table.className).toBe("ui-table");
    expect(table.parentElement?.className).toBe("ui-table__container");
    expect(screen.getByText("Name").className).toBe("ui-table__head");
    expect(screen.getByText("Ada").className).toBe("ui-table__cell");
    expect(screen.getByText("Name").closest("tr")?.className).toBe("ui-table__row");
  });

  it("renders footer and caption parts", () => {
    const mounted = render(Table, {
      slots: {
        default: () => [
          h(TableCaption, null, { default: () => "Total" }),
          h(TableFooter, null, {
            default: () =>
              h(TableRow, null, {
                default: () => h(TableCell, null, { default: () => "3" }),
              }),
          }),
        ],
      },
    });
    const container = mounted.container;
    expect(container.querySelector(".ui-table__footer")).not.toBeNull();
    expect(container.querySelector(".ui-table__caption")).not.toBeNull();
  });

  it("drops every ui- class when unstyled", () => {
    const mounted = render(Table, { props: { unstyled: true, className: "own" } });
    const container = mounted.container;
    const table = container.querySelector("table");
    expect(table?.className).toBe("own");
    expect(container.firstElementChild?.className).toBe("");
  });
});
