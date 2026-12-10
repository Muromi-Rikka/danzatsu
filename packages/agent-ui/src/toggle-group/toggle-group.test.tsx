import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToggleGroup, ToggleGroupItem } from "./toggle-group";

describe("ToggleGroup", () => {
  it("renders the group and its items with base classes and attributes", () => {
    const { container } = render(
      <ToggleGroup aria-label="Align" type="single" defaultValue="left" variant="outline" size="sm">
        <ToggleGroupItem value="left" aria-label="Left" />
        <ToggleGroupItem value="right" aria-label="Right" />
      </ToggleGroup>,
    );
    const group = container.querySelector(".ui-toggle-group");
    expect(group?.getAttribute("data-variant")).toBe("outline");
    expect(group?.getAttribute("data-size")).toBe("sm");
    const items = screen.getAllByRole("button");
    expect(items[0]!.className).toBe("ui-toggle-group__item");
    expect(items[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(items[1]!.getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps caller classes and drops ui- classes when unstyled", () => {
    const { container, rerender } = render(
      <ToggleGroup aria-label="Align" className="own">
        <ToggleGroupItem value="left" aria-label="Left" className="item" />
      </ToggleGroup>,
    );
    expect(container.querySelector(".ui-toggle-group")?.className).toBe("ui-toggle-group own");
    expect(screen.getByRole("button").className).toBe("ui-toggle-group__item item");
    rerender(
      <ToggleGroup aria-label="Align" className="own" unstyled>
        <ToggleGroupItem value="left" aria-label="Left" className="item" unstyled />
      </ToggleGroup>,
    );
    expect(container.querySelector(".own")?.className).toBe("own");
    expect(screen.getByRole("button").className).toBe("item");
  });

  it("keeps one value in single mode and reports a string", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <ToggleGroup
        aria-label="Align"
        type="single"
        defaultValue="left"
        onValueChange={onValueChange}
      >
        <ToggleGroupItem value="left" aria-label="Left" />
        <ToggleGroupItem value="right" aria-label="Right" />
      </ToggleGroup>,
    );
    await user.click(screen.getByRole("button", { name: "Right" }));
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange.mock.calls[0]![0]).toBe("right");
    expect(screen.getByRole("button", { name: "Right" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Left" }).getAttribute("aria-pressed")).toBe("false");
  });

  it("keeps the controlled value while reporting the request", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <ToggleGroup aria-label="Align" type="single" value="left" onValueChange={onValueChange}>
        <ToggleGroupItem value="left" aria-label="Left" />
        <ToggleGroupItem value="right" aria-label="Right" />
      </ToggleGroup>,
    );
    await user.click(screen.getByRole("button", { name: "Right" }));
    expect(onValueChange.mock.calls[0]![0]).toBe("right");
    expect(screen.getByRole("button", { name: "Left" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("keeps several values in multiple mode and reports an array", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <ToggleGroup
        aria-label="Align"
        type="multiple"
        defaultValue={["left"]}
        onValueChange={onValueChange}
      >
        <ToggleGroupItem value="left" aria-label="Left" />
        <ToggleGroupItem value="right" aria-label="Right" />
      </ToggleGroup>,
    );
    await user.click(screen.getByRole("button", { name: "Right" }));
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange.mock.calls[0]![0]).toEqual(["left", "right"]);
    expect(screen.getByRole("button", { name: "Left" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: "Right" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("moves focus between items with the arrow keys and ignores them while disabled", async () => {
    const user = userEvent.setup();
    render(
      <ToggleGroup aria-label="Align" type="single">
        <ToggleGroupItem value="left" aria-label="Left" />
        <ToggleGroupItem value="right" aria-label="Right" />
      </ToggleGroup>,
    );
    const left = screen.getByRole("button", { name: "Left" });
    left.focus();
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Right" }));
    const disabledGroup = render(
      <ToggleGroup aria-label="Disabled align" disabled>
        <ToggleGroupItem value="left" aria-label="Disabled left" />
      </ToggleGroup>,
    );
    expect(
      disabledGroup.container.querySelector(".ui-toggle-group")?.hasAttribute("data-disabled"),
    ).toBe(true);
  });
});
