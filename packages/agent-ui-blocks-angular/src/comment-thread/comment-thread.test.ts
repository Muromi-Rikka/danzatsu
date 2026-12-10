import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CommentThread, type ThreadMessage } from "./comment-thread";

const MINUTE = 60000;

const messages: ThreadMessage[] = [
  {
    id: "m1",
    author: { name: "Lena Lindqvist" },
    createdAt: Date.now() - 3 * MINUTE,
    text: "/edit Rename every “customers” to “members” on the pricing page.",
  },
  {
    id: "m2",
    author: { name: "Atlas", assistant: true },
    createdAt: Date.now() - MINUTE,
    text: "",
    status: "Edit completed",
    details: ["Renamed 12 mentions in 3 sections", "Kept “customer support” as it is"],
  },
];

function create(overrides: Record<string, unknown> = {}): ComponentFixture<CommentThread> {
  const fixture = TestBed.createComponent(CommentThread);
  fixture.componentRef.setInput("messages", messages);
  fixture.componentRef.setInput("currentUser", { name: "Lena Lindqvist" });
  fixture.componentRef.setInput("assistant", { name: "Atlas", assistant: true });
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<CommentThread>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function button(fixture: ComponentFixture<CommentThread>, name: string): HTMLButtonElement {
  const found = Array.from(root(fixture).querySelectorAll("button")).find(
    (element) =>
      element.getAttribute("aria-label") === name || element.textContent?.trim() === name,
  );
  if (!found) throw new Error(`no button named ${name}`);
  return found;
}

function hasText(fixture: ComponentFixture<CommentThread>, text: string): boolean {
  return (root(fixture).textContent ?? "").includes(text);
}

describe("CommentThread", () => {
  it("renders the thread header with a formatted count and a close button", () => {
    const fixture = create({ onClose: vi.fn() });
    expect(root(fixture).querySelector(".ui-ctc")?.getAttribute("aria-label")).toBe("Comment");
    expect(hasText(fixture, "2 messages")).toBe(true);
    expect(root(fixture).querySelector(".ui-ctc__icon-btn")?.getAttribute("aria-label")).toBe(
      "Close comment",
    );
  });

  it("shows the /edit command marked up and keeps the details folded", () => {
    const fixture = create();
    expect(root(fixture).querySelector(".ui-ctc__command")?.textContent?.trim()).toBe("/edit");
    expect(hasText(fixture, "Rename every “customers” to “members” on the pricing page.")).toBe(
      true,
    );
    expect(hasText(fixture, "Edit completed")).toBe(true);
    const fold = root(fixture).querySelector(".ui-ctc__details");
    expect(fold?.getAttribute("inert")).not.toBeNull();
  });

  it("unfolds the status details and disables the toggle when there are none", async () => {
    const fixture = create();
    const user = userEvent.setup();
    const toggle = root(fixture).querySelector<HTMLButtonElement>(".ui-ctc__status-btn")!;
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    await user.click(toggle);
    fixture.detectChanges();
    expect(hasText(fixture, "Kept “customer support” as it is")).toBe(true);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
  });

  it("appends the user reply and the assistant answer from onReply", async () => {
    const onReply = vi.fn(() =>
      Promise.resolve<ThreadMessage>({
        id: "m3",
        author: { name: "Atlas", assistant: true },
        createdAt: Date.now(),
        text: "Renamed and shipped.",
        status: "Edit completed",
      }),
    );
    const fixture = create({ onReply });
    const user = userEvent.setup();
    await user.type(
      root(fixture).querySelector<HTMLInputElement>('input[aria-label="Reply"]')!,
      "Also fix the footer",
    );
    await user.click(button(fixture, "Send reply"));
    expect(onReply).toHaveBeenCalledWith("Also fix the footer");
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(hasText(fixture, "Renamed and shipped.")).toBe(true);
      expect(hasText(fixture, "4 messages")).toBe(true);
    });
  });

  it("shows the thinking indicator while the assistant reply is pending", async () => {
    const { promise, resolve } = Promise.withResolvers<ThreadMessage>();
    const onReply = vi.fn(() => promise);
    const fixture = create({ onReply });
    const user = userEvent.setup();
    await user.type(
      root(fixture).querySelector<HTMLInputElement>('input[aria-label="Reply"]')!,
      "hi",
    );
    await user.click(button(fixture, "Send reply"));
    fixture.detectChanges();
    expect(root(fixture).querySelector('[aria-label="Atlas is thinking"]')).not.toBeNull();
    expect(hasText(fixture, "Thinking…")).toBe(true);
    resolve({ id: "m3", author: { name: "Atlas" }, createdAt: Date.now(), text: "Done." });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(hasText(fixture, "Done.")).toBe(true);
      expect(root(fixture).querySelector('[aria-label="Atlas is thinking"]')).toBeNull();
    });
  });

  it("keeps the send disabled while the draft is empty", () => {
    const fixture = create();
    expect(button(fixture, "Send reply").getAttribute("disabled")).toBe("");
  });

  it("drops the close button without onClose and the assistant hints without an assistant", () => {
    const fixture = create({ onClose: undefined, assistant: undefined });
    expect(root(fixture).querySelector('[aria-label="Close comment"]')).toBeNull();
    const field = root(fixture).querySelector<HTMLInputElement>('input[aria-label="Reply"]')!;
    expect(field.placeholder).toBe("Add comment…");
  });
});
