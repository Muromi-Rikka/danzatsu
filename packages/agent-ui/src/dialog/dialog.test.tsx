import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./dialog";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

function openDialog() {
  return render(
    <Dialog>
      <DialogTrigger>Share</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share link</DialogTitle>
          <DialogDescription>Anyone with the link can view it.</DialogDescription>
        </DialogHeader>
        <DialogClose>Done</DialogClose>
      </DialogContent>
    </Dialog>,
  );
}

describe("Dialog", () => {
  it("renders the trigger closed and opens the content on press", async () => {
    const user = userEvent.setup();
    openDialog();
    const trigger = screen.getByRole("button", { name: "Share" });
    expect(trigger.className).toBe("ui-dialog__trigger");
    expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
    expect(trigger.hasAttribute("data-open")).toBe(false);
    expect(screen.queryByRole("dialog", { hidden: true })).toBeNull();
    await user.click(trigger);
    await waitFor(() => expect(screen.getByRole("dialog", { hidden: true })).toBeInTheDocument());
    expect(trigger.hasAttribute("data-open")).toBe(true);
    expect(screen.getByText("Share link").className).toBe("ui-dialog__title");
    expect(screen.getByText("Anyone with the link can view it.").className).toBe(
      "ui-dialog__description",
    );
    expect(screen.getByText("Done").className).toBe("ui-dialog__close");
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    openDialog();
    const trigger = screen.getByRole("button", { name: "Share" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { hidden: true });
    await user.type(dialog, "{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("closes on an outside press", async () => {
    const user = userEvent.setup();
    openDialog();
    await user.click(screen.getByRole("button", { name: "Share" }));
    await screen.findByRole("dialog", { hidden: true });
    await user.click(document.body);
    await waitFor(() => expect(screen.queryByRole("dialog", { hidden: true })).toBeNull());
  });

  it("applies the portal defaults to the content and keeps caller classes", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Dialog onOpenChange={onOpenChange}>
        <DialogTrigger className="own">Open</DialogTrigger>
        <DialogContent className="own" unstyled>
          <DialogTitle>Plain</DialogTitle>
        </DialogContent>
      </Dialog>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    await screen.findByRole("dialog", { hidden: true });
    const dialog = screen.getByRole("dialog", { hidden: true });
    expect(dialog.className).toBe("own");
    expect(dialog.hasAttribute("data-size")).toBe(false);
    expect(onOpenChange).toHaveBeenCalledWith(true, expect.anything());
  });

  it("renders the single child as the trigger with asChild", () => {
    render(
      <Dialog>
        <DialogTrigger asChild>
          <a href="/share">Share</a>
        </DialogTrigger>
      </Dialog>,
    );
    const link = screen.getByRole("link", { name: "Share" });
    expect(link.className).toBe("ui-dialog__trigger");
    expect(link.getAttribute("href")).toBe("/share");
  });
});
