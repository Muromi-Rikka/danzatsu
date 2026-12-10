import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { fireEvent, render, screen, waitFor } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "./tooltip";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

function renderTooltip(unstyled = false) {
  return render(() => (
    <TooltipProvider delayDuration={0}>
      <Tooltip>
        <TooltipTrigger>Hover me</TooltipTrigger>
        <TooltipContent unstyled={unstyled} class="own">
          Saves your changes
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  ));
}

describe("Tooltip", () => {
  it("opens on hover with the tooltip role and the arrow", async () => {
    const user = userEvent.setup();
    renderTooltip();
    flush();
    const trigger = screen.getByRole("button", { name: "Hover me" });
    expect(trigger.className).toBe("ui-tooltip__trigger");
    await user.hover(trigger);
    const tip = await screen.findByRole("tooltip", { hidden: true });
    expect(tip.className).toBe("ui-tooltip__content own");
    expect(screen.getByText("Saves your changes")).toBeInTheDocument();
    expect(tip.querySelector(".ui-tooltip__arrow")).not.toBeNull();
  });

  it("opens on keyboard focus and closes on Escape", async () => {
    const user = userEvent.setup();
    renderTooltip();
    flush();
    await user.tab();
    const tip = await screen.findByRole("tooltip", { hidden: true });
    await user.keyboard("{Escape}");
    await waitFor(() => expect(tip.hasAttribute("data-open")).toBe(false));
    expect(tip).toBeInTheDocument();
  });

  it("closes when the pointer leaves the trigger", async () => {
    const user = userEvent.setup();
    renderTooltip();
    flush();
    const trigger = screen.getByRole("button", { name: "Hover me" });
    await user.hover(trigger);
    const tip = await screen.findByRole("tooltip", { hidden: true });
    fireEvent.pointerLeave(trigger, { clientX: 1000, clientY: 1000, pointerType: "mouse" });
    await waitFor(() => expect(tip.hasAttribute("data-open")).toBe(false));
  });

  it("drops ui- classes when the content is unstyled", async () => {
    const user = userEvent.setup();
    renderTooltip(true);
    flush();
    await user.hover(screen.getByRole("button", { name: "Hover me" }));
    const tip = await screen.findByRole("tooltip", { hidden: true });
    expect(tip.className).toBe("own");
  });

  it("opens when a signal toggles open after render", async () => {
    const [open, setOpen] = createSignal(false);
    render(() => (
      <Tooltip open={open()}>
        <TooltipTrigger>Signal</TooltipTrigger>
        <TooltipContent>Controlled</TooltipContent>
      </Tooltip>
    ));
    flush();
    setOpen(true);
    flush();
    await waitFor(() =>
      expect(screen.getByRole("tooltip", { hidden: true }).hasAttribute("data-open")).toBe(true),
    );
    setOpen(false);
    flush();
    await waitFor(() =>
      expect(screen.getByRole("tooltip", { hidden: true }).hasAttribute("data-open")).toBe(false),
    );
  });
});
