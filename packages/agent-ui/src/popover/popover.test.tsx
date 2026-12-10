import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "./popover";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

describe("Popover", () => {
  it("opens in place with its parts and the trigger's popup ARIA", async () => {
    const user = userEvent.setup();
    render(
      <Popover>
        <PopoverTrigger>Open popover</PopoverTrigger>
        <PopoverContent>
          <PopoverHeader>
            <PopoverTitle>Dimensions</PopoverTitle>
            <PopoverDescription>Set the layout size.</PopoverDescription>
          </PopoverHeader>
        </PopoverContent>
      </Popover>,
    );
    const trigger = screen.getByRole("button", { name: "Open popover" });
    expect(trigger.className).toBe("ui-popover__trigger");
    expect(trigger.getAttribute("aria-haspopup")).toBeTruthy();
    await user.click(trigger);
    const panel = await screen.findByRole("dialog", { hidden: true });
    expect(panel.className).toBe("ui-popover__content");
    expect(screen.getByText("Dimensions").className).toBe("ui-popover__title");
    expect(screen.getByText("Set the layout size.").className).toBe("ui-popover__description");
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(
      <Popover>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent>
          <PopoverTitle>Title</PopoverTitle>
        </PopoverContent>
      </Popover>,
    );
    const trigger = screen.getByRole("button", { name: "Open" });
    await user.click(trigger);
    const panel = await screen.findByRole("dialog", { hidden: true });
    await user.type(panel, "{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("closes on an outside press", async () => {
    const user = userEvent.setup();
    render(
      <Popover>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent>Body</PopoverContent>
      </Popover>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    await screen.findByRole("dialog", { hidden: true });
    await user.click(document.body);
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
  });

  it("drops ui- classes when the content is unstyled and renders the anchor", async () => {
    const user = userEvent.setup();
    render(
      <Popover>
        <PopoverAnchor className="anchor" />
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent unstyled className="own">
          Plain
        </PopoverContent>
      </Popover>,
    );
    expect(screen.getByText("", { selector: ".anchor" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open" }));
    const panel = await screen.findByRole("dialog", { hidden: true });
    expect(panel.className).toBe("own");
  });

  it("opens when open changes after render", async () => {
    const { rerender } = render(
      <Popover open={false}>
        <PopoverContent>
          <PopoverTitle>Controlled</PopoverTitle>
        </PopoverContent>
      </Popover>,
    );
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    rerender(
      <Popover open>
        <PopoverContent>
          <PopoverTitle>Controlled</PopoverTitle>
        </PopoverContent>
      </Popover>,
    );
    await waitFor(() => expect(screen.getByRole("dialog", { hidden: true })).toBeInTheDocument());
    rerender(
      <Popover open={false}>
        <PopoverContent>
          <PopoverTitle>Controlled</PopoverTitle>
        </PopoverContent>
      </Popover>,
    );
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
  });
});
