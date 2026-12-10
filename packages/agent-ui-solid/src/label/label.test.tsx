import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Label } from "./label";

describe("Label", () => {
  it("renders the base class and names the control", () => {
    render(() => (
      <>
        <Label for="name">Name</Label>
        <input id="name" aria-label="Name" />
      </>
    ));
    flush();
    const label = screen.getByText("Name");
    expect(label.className).toBe("ui-label");
    expect(label.getAttribute("for")).toBe("name");
  });

  it("focuses the control when pressed", async () => {
    const user = userEvent.setup();
    render(() => (
      <>
        <Label for="name">Name</Label>
        <input id="name" aria-label="Name" />
      </>
    ));
    flush();
    await user.click(screen.getByText("Name"));
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
  });

  it("drops every ui- class when unstyled", () => {
    render(() => (
      <Label unstyled class="own">
        Name
      </Label>
    ));
    flush();
    expect(screen.getByText("Name").className).toBe("own");
  });

  it("reacts when the for target changes after render", () => {
    const [target, setTarget] = createSignal("first");
    render(() => (
      <>
        <Label for={target()}>Name</Label>
        <input id="first" aria-label="First" />
        <input id="second" aria-label="Second" />
      </>
    ));
    flush();
    expect(screen.getByText("Name").getAttribute("for")).toBe("first");
    setTarget("second");
    flush();
    expect(screen.getByText("Name").getAttribute("for")).toBe("second");
  });
});
