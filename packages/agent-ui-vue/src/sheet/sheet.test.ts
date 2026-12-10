import { describe, expect, it } from "vitest";
import { h } from "vue";
import { screen, waitFor } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "./sheet";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

function renderSheet(side: "left" | "right" = "right", unstyled = false) {
  return render(
    h(
      Sheet,
      { side },
      {
        default: () => [
          h(SheetTrigger, null, { default: () => "Open sheet" }),
          h(
            SheetContent,
            { side, unstyled, className: "own" },
            {
              default: () => [
                h(SheetHeader, null, {
                  default: () => [
                    h(SheetTitle, null, { default: () => "Edit profile" }),
                    h(SheetDescription, null, { default: () => "Make the changes and save." }),
                  ],
                }),
                h(SheetFooter, null, {
                  default: () => h(SheetClose, null, { default: () => "Done" }),
                }),
              ],
            },
          ),
        ],
      },
    ),
  );
}

describe("Sheet", () => {
  it("opens from the trigger with the right side by default", async () => {
    const user = userEvent.setup();
    renderSheet();
    const trigger = screen.getByRole("button", { name: "Open sheet" });
    expect(trigger.className).toBe("ui-sheet__trigger");
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { hidden: true });
    expect(dialog.className).toBe("ui-sheet__content own");
    expect(dialog.getAttribute("data-side")).toBe("right");
    expect(screen.getByText("Edit profile").className).toBe("ui-sheet__title");
    expect(screen.getByText("Make the changes and save.").className).toBe("ui-sheet__description");
    expect(screen.getByText("Done").className).toBe("ui-sheet__close");
  });

  it("slides from the left when the side is set", async () => {
    const user = userEvent.setup();
    renderSheet("left");
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    expect(dialog.getAttribute("data-side")).toBe("left");
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    renderSheet();
    const trigger = screen.getByRole("button", { name: "Open sheet" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { hidden: true });
    await user.type(dialog, "{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("drops ui- classes when the content is unstyled", async () => {
    const user = userEvent.setup();
    renderSheet("right", true);
    await user.click(screen.getByRole("button", { name: "Open sheet" }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    expect(dialog.className).toBe("own");
  });
});
