import { describe, expect, it } from "vitest";
import { h } from "vue";
import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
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
      h(Popover, null, {
        default: () => [
          h(PopoverTrigger, null, { default: () => "Open popover" }),
          h(PopoverContent, null, {
            default: () =>
              h(PopoverHeader, null, {
                default: () => [
                  h(PopoverTitle, null, { default: () => "Dimensions" }),
                  h(PopoverDescription, null, { default: () => "Set the layout size." }),
                ],
              }),
          }),
        ],
      }),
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
      h(Popover, null, {
        default: () => [
          h(PopoverTrigger, null, { default: () => "Open" }),
          h(PopoverContent, null, {
            default: () => h(PopoverTitle, null, { default: () => "Title" }),
          }),
        ],
      }),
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
      h(Popover, null, {
        default: () => [
          h(PopoverTrigger, null, { default: () => "Open" }),
          h(PopoverContent, null, { default: () => "Body" }),
        ],
      }),
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    await screen.findByRole("dialog", { hidden: true });
    await user.click(document.body);
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
  });

  it("drops ui- classes when the content is unstyled and renders the anchor", async () => {
    const user = userEvent.setup();
    render(
      h(Popover, null, {
        default: () => [
          h(PopoverAnchor, { className: "anchor" }),
          h(PopoverTrigger, null, { default: () => "Open" }),
          h(PopoverContent, { unstyled: true, className: "own" }, { default: () => "Plain" }),
        ],
      }),
    );
    expect(screen.getByText("", { selector: ".anchor" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open" }));
    const panel = await screen.findByRole("dialog", { hidden: true });
    expect(panel.className).toBe("own");
  });

  it("opens when open changes after render", async () => {
    const view = render(Popover, {
      props: { open: false },
      slots: {
        default: () =>
          h(PopoverContent, null, {
            default: () => h(PopoverTitle, null, { default: () => "Controlled" }),
          }),
      },
    });
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    await view.rerender({ open: true });
    await waitFor(() => expect(screen.getByRole("dialog", { hidden: true })).toBeInTheDocument());
    await view.rerender({ open: false });
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
  });
});
