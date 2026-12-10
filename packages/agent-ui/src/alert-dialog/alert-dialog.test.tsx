import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./alert-dialog";

if (!Element.prototype.getAnimations) {
  Element.prototype.getAnimations = () => [];
}
if (!performance.getEntriesByType) {
  performance.getEntriesByType = () => [];
}

function renderDialog(size?: "default" | "sm", onOpenChange = vi.fn()) {
  return render(
    <AlertDialog onOpenChange={onOpenChange} dismissible={false}>
      <AlertDialogTrigger>Delete</AlertDialogTrigger>
      <AlertDialogContent size={size}>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this draft?</AlertDialogTitle>
          <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>,
  );
}

describe("AlertDialog", () => {
  it("opens with the alert dialog role and its parts keep their classes", async () => {
    const user = userEvent.setup();
    renderDialog();
    const trigger = screen.getByRole("button", { name: "Delete" });
    expect(trigger.getAttribute("aria-haspopup")).toBeTruthy();
    await user.click(trigger);
    const dialog = await screen.findByRole("alertdialog", { hidden: true });
    const content = within(dialog);
    expect(dialog.className).toBe("ui-alert-dialog__content");
    expect(dialog.getAttribute("data-size")).toBe("default");
    expect(screen.getByText("Delete this draft?").className).toBe("ui-alert-dialog__title");
    expect(content.getByText("Cancel").getAttribute("data-variant")).toBe("outline");
    expect(
      content.getByRole("button", { name: "Delete", hidden: true }).getAttribute("data-variant"),
    ).toBe("default");
  });

  it("does not close on Escape and closes from Cancel, returning focus", async () => {
    const user = userEvent.setup();
    renderDialog();
    const trigger = screen.getByRole("button", { name: "Delete" });
    await user.click(trigger);
    const dialog = await screen.findByRole("alertdialog", { hidden: true });
    await user.type(dialog, "{Escape}");
    expect(screen.queryByRole("alertdialog", { hidden: true })).not.toBeNull();
    await user.click(screen.getByText("Cancel"));
    await waitFor(() => expect(screen.queryByRole("alertdialog", { hidden: true })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("applies the sm size and destructive action variant", async () => {
    const user = userEvent.setup();
    render(
      <AlertDialog>
        <AlertDialogTrigger>Remove</AlertDialogTrigger>
        <AlertDialogContent size="sm">
          <AlertDialogTitle>Remove?</AlertDialogTitle>
          <AlertDialogDescription>Gone for good.</AlertDialogDescription>
          <AlertDialogFooter>
            <AlertDialogCancel size="sm">Keep</AlertDialogCancel>
            <AlertDialogAction size="sm" variant="destructive">
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>,
    );
    await user.click(screen.getByRole("button", { name: "Remove" }));
    const dialog = await screen.findByRole("alertdialog", { hidden: true });
    expect(dialog.getAttribute("data-size")).toBe("sm");
    const action = within(dialog).getByRole("button", { name: "Remove", hidden: true });
    expect(action.getAttribute("data-variant")).toBe("destructive");
    expect(action.getAttribute("data-size")).toBe("sm");
  });

  it("drops ui- classes on the content when unstyled", async () => {
    const user = userEvent.setup();
    render(
      <AlertDialog>
        <AlertDialogTrigger>Open</AlertDialogTrigger>
        <AlertDialogContent unstyled className="own">
          <AlertDialogTitle>Plain</AlertDialogTitle>
          <AlertDialogDescription>No classes.</AlertDialogDescription>
        </AlertDialogContent>
      </AlertDialog>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("alertdialog", { hidden: true });
    expect(dialog.className).toBe("own");
    expect(dialog.hasAttribute("data-size")).toBe(false);
  });

  it("renders the single child as the trigger with asChild", () => {
    render(
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <a href="/danger">Danger zone</a>
        </AlertDialogTrigger>
      </AlertDialog>,
    );
    const link = screen.getByRole("link", { name: "Danger zone" });
    expect(link.className).toBe("ui-alert-dialog__trigger");
    expect(link.getAttribute("href")).toBe("/danger");
  });
});
