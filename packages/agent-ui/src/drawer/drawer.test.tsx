import { describe, expect, it } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "./drawer";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

describe("Drawer", () => {
  it("opens from the bottom by default with its parts", async () => {
    const user = userEvent.setup();
    render(
      <Drawer>
        <DrawerTrigger>Open drawer</DrawerTrigger>
        <DrawerContent>
          <DrawerHandle aria-label="Resize" />
          <DrawerHeader>
            <DrawerTitle>Filters</DrawerTitle>
            <DrawerDescription>Choose what to show.</DrawerDescription>
          </DrawerHeader>
          <DrawerFooter>
            <DrawerClose>Apply</DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>,
    );
    const trigger = screen.getByRole("button", { name: "Open drawer" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { hidden: true });
    expect(dialog.className).toBe("ui-drawer__content");
    expect(dialog.getAttribute("data-side")).toBe("bottom");
    expect(screen.getByText("Filters").className).toBe("ui-drawer__title");
    expect(screen.getByText("Choose what to show.").className).toBe("ui-drawer__description");
    expect(screen.getByRole("button", { name: "Resize", hidden: true })).toBeInTheDocument();
  });

  it("slides from the requested side and styles the grabber", async () => {
    const user = userEvent.setup();
    render(
      <Drawer side="right">
        <DrawerTrigger>Open</DrawerTrigger>
        <DrawerContent side="right">
          <DrawerHandle aria-label="Resize" className="own" />
          <DrawerTitle>Sides</DrawerTitle>
        </DrawerContent>
      </Drawer>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    expect(dialog.getAttribute("data-side")).toBe("right");
    const handle = screen.getByRole("button", { name: "Resize", hidden: true });
    expect(handle.className).toBe("ui-drawer__handle own");
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    render(
      <Drawer>
        <DrawerTrigger>Open</DrawerTrigger>
        <DrawerContent>
          <DrawerTitle>Close me</DrawerTitle>
        </DrawerContent>
      </Drawer>,
    );
    const trigger = screen.getByRole("button", { name: "Open" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { hidden: true });
    await user.type(dialog, "{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("drops ui- classes when the content is unstyled", async () => {
    const user = userEvent.setup();
    render(
      <Drawer>
        <DrawerTrigger>Open</DrawerTrigger>
        <DrawerContent unstyled className="own">
          <DrawerTitle>Plain</DrawerTitle>
        </DrawerContent>
      </Drawer>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("dialog", { hidden: true });
    expect(dialog.className).toBe("own");
  });

  it("renders the single child as the trigger with asChild", () => {
    render(
      <Drawer>
        <DrawerTrigger asChild>
          <a href="/filters">Filters</a>
        </DrawerTrigger>
      </Drawer>,
    );
    const link = screen.getByRole("link", { name: "Filters" });
    expect(link.className).toBe("ui-drawer__trigger");
    expect(link.getAttribute("href")).toBe("/filters");
  });
});
