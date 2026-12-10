import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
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
    <Sheet side={side}>
      <SheetTrigger>Open sheet</SheetTrigger>
      <SheetContent side={side} unstyled={unstyled} className="own">
        <SheetHeader>
          <SheetTitle>Edit profile</SheetTitle>
          <SheetDescription>Make the changes and save.</SheetDescription>
        </SheetHeader>
        <SheetFooter>
          <SheetClose>Done</SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>,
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
