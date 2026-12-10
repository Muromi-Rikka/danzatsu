import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Label } from "./label";

describe("Label", () => {
  it("renders the base class and names the control", () => {
    render(
      <>
        <Label htmlFor="name">Name</Label>
        <input id="name" aria-label="Name" />
      </>,
    );
    const label = screen.getByText("Name");
    expect(label.className).toBe("ui-label");
    expect(label.getAttribute("for")).toBe("name");
  });

  it("focuses the control when pressed", async () => {
    const user = userEvent.setup();
    render(
      <>
        <Label htmlFor="name">Name</Label>
        <input id="name" aria-label="Name" />
      </>,
    );
    await user.click(screen.getByText("Name"));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
  });

  it("drops every ui- class when unstyled", () => {
    render(
      <Label unstyled className="own">
        Name
      </Label>,
    );
    expect(screen.getByText("Name").className).toBe("own");
  });
});
