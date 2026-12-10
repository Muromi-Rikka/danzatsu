import { describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { screen, waitFor, within } from "@testing-library/vue";
import { render } from "../test-utils";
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

function renderDialog(
  size?: "default" | "sm",
  onOpenChange: (open: boolean, details: unknown) => unknown = vi.fn(),
) {
  return render(
    h(
      AlertDialog,
      { onOpenChange, dismissible: false },
      {
        default: () => [
          h(AlertDialogTrigger, null, { default: () => "Delete" }),
          h(
            AlertDialogContent,
            { size },
            {
              default: () => [
                h(AlertDialogHeader, null, {
                  default: () => [
                    h(AlertDialogTitle, null, { default: () => "Delete this draft?" }),
                    h(AlertDialogDescription, null, {
                      default: () => "This action cannot be undone.",
                    }),
                  ],
                }),
                h(AlertDialogFooter, null, {
                  default: () => [
                    h(AlertDialogCancel, null, { default: () => "Cancel" }),
                    h(AlertDialogAction, null, { default: () => "Delete" }),
                  ],
                }),
              ],
            },
          ),
        ],
      },
    ),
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
      h(AlertDialog, null, {
        default: () => [
          h(AlertDialogTrigger, null, { default: () => "Remove" }),
          h(
            AlertDialogContent,
            { size: "sm" },
            {
              default: () => [
                h(AlertDialogTitle, null, { default: () => "Remove?" }),
                h(AlertDialogDescription, null, { default: () => "Gone for good." }),
                h(AlertDialogFooter, null, {
                  default: () => [
                    h(AlertDialogCancel, { size: "sm" }, { default: () => "Keep" }),
                    h(
                      AlertDialogAction,
                      { size: "sm", variant: "destructive" },
                      {
                        default: () => "Remove",
                      },
                    ),
                  ],
                }),
              ],
            },
          ),
        ],
      }),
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
      h(AlertDialog, null, {
        default: () => [
          h(AlertDialogTrigger, null, { default: () => "Open" }),
          h(
            AlertDialogContent,
            { unstyled: true, className: "own" },
            {
              default: () => [
                h(AlertDialogTitle, null, { default: () => "Plain" }),
                h(AlertDialogDescription, null, { default: () => "No classes." }),
              ],
            },
          ),
        ],
      }),
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = await screen.findByRole("alertdialog", { hidden: true });
    expect(dialog.className).toBe("own");
    expect(dialog.hasAttribute("data-size")).toBe(false);
  });

  it("renders the single child as the trigger with asChild", () => {
    render(
      h(AlertDialog, null, {
        default: () =>
          h(
            AlertDialogTrigger,
            { asChild: true },
            {
              render: ({ props }: { props: Record<string, unknown> }) =>
                h("a", { ...props, href: "/danger" }, "Danger zone"),
            },
          ),
      }),
    );
    const link = screen.getByRole("link", { name: "Danger zone" });
    expect(link.className).toBe("ui-alert-dialog__trigger");
    expect(link.getAttribute("href")).toBe("/danger");
  });
});
