import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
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
    render(
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow>
            <TableCell>Ada</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const table = screen.getByRole("table");
    expect(table.className).toBe("ui-table");
    expect(table.parentElement?.className).toBe("ui-table__container");
    expect(screen.getByText("Name").className).toBe("ui-table__head");
    expect(screen.getByText("Ada").className).toBe("ui-table__cell");
    expect(screen.getByText("Name").closest("tr")?.className).toBe("ui-table__row");
  });

  it("renders footer and caption parts", () => {
    const { container } = render(
      <Table>
        <TableCaption>Total</TableCaption>
        <TableFooter>
          <TableRow>
            <TableCell>3</TableCell>
          </TableRow>
        </TableFooter>
      </Table>,
    );
    expect(container.querySelector(".ui-table__footer")).not.toBeNull();
    expect(container.querySelector(".ui-table__caption")).not.toBeNull();
  });

  it("drops every ui- class when unstyled", () => {
    const { container } = render(<Table unstyled className="own" />);
    const table = container.querySelector("table");
    expect(table?.className).toBe("own");
    expect(container.firstElementChild?.className).toBe("");
  });
});
