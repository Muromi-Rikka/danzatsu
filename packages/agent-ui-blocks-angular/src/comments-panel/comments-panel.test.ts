import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CommentsPanel, type PanelComment } from "./comments-panel";

const MINUTE = 60000;

const comments: PanelComment[] = [
  {
    id: "1",
    author: { name: "Mara Lindqvist" },
    createdAt: Date.now() - 2 * MINUTE,
    text: "/edit Rename every “customers” to “members” on the pricing page.",
  },
  {
    id: "2",
    author: { name: "Jonas Weber" },
    createdAt: Date.now() - 5 * MINUTE,
    text: "Should we mention the launch discount in the hero too?",
  },
  {
    id: "3",
    author: { name: "Lena Hart" },
    createdAt: Date.now() - 11 * MINUTE,
    text: "The new illustrations look great on mobile.",
  },
  {
    id: "4",
    author: { name: "Theo Brandt" },
    createdAt: Date.now() - 18 * MINUTE,
    text: "/edit Shorten every FAQ answer to two sentences.",
  },
];

function create(overrides: Record<string, unknown> = {}): ComponentFixture<CommentsPanel> {
  const fixture = TestBed.createComponent(CommentsPanel);
  fixture.componentRef.setInput("comments", comments);
  fixture.componentRef.setInput("currentUser", { name: "Noah Keller" });
  for (const [key, value] of Object.entries(overrides)) fixture.componentRef.setInput(key, value);
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<CommentsPanel>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function hasText(fixture: ComponentFixture<CommentsPanel>, text: string): boolean {
  return (root(fixture).textContent ?? "").includes(text);
}

function tab(fixture: ComponentFixture<CommentsPanel>, name: string): HTMLButtonElement {
  const found = Array.from(root(fixture).querySelectorAll<HTMLButtonElement>("[role='tab']")).find(
    (element) => (element.textContent ?? "").trim().startsWith(name),
  );
  if (!found) throw new Error(`no tab named ${name}`);
  return found;
}

function runEditButton(fixture: ComponentFixture<CommentsPanel>): HTMLButtonElement {
  const found = Array.from(root(fixture).querySelectorAll<HTMLButtonElement>("button")).find(
    (element) => element.textContent?.includes("Run edit"),
  );
  if (!found) throw new Error("no Run edit button");
  return found;
}

describe("CommentsPanel", () => {
  it("renders the tabs with the edits badge and the comment feed", () => {
    const fixture = create({ onClose: vi.fn() });
    expect(root(fixture).querySelector(".ui-cpc")?.getAttribute("aria-label")).toBe("Comments");
    const tabs = Array.from(root(fixture).querySelectorAll("[role='tab']"));
    expect(tabs.map((item) => item.getAttribute("aria-selected"))).toEqual([
      "true",
      "false",
      "false",
    ]);
    expect(root(fixture).querySelector(".ui-cpc__count")?.textContent?.trim()).toBe("2");
    expect(root(fixture).querySelector(".ui-cpc__command")?.textContent?.trim()).toBe("/Edit");
    expect(hasText(fixture, "The new illustrations look great on mobile.")).toBe(true);
    expect(root(fixture).querySelector(".ui-cpc__icon-btn")?.getAttribute("aria-label")).toBe(
      "Close comments",
    );
  });

  it("filters to questions and edits", async () => {
    const fixture = create();
    const user = userEvent.setup();
    await user.click(tab(fixture, "Questions"));
    fixture.detectChanges();
    expect(hasText(fixture, "Should we mention the launch discount in the hero too?")).toBe(true);
    expect(root(fixture).querySelector(".ui-cpc__command")).toBeNull();
    await user.click(tab(fixture, "Edits"));
    fixture.detectChanges();
    expect(hasText(fixture, "Shorten every FAQ answer to two sentences.")).toBe(true);
    expect(hasText(fixture, "The new illustrations look great on mobile.")).toBe(false);
  });

  it("runs an edit through the busy shimmer to Edit applied and back", async () => {
    const { promise, resolve } = Promise.withResolvers<void>();
    const onRunEdit = vi.fn(() => promise);
    const fixture = create({ onRunEdit });
    const user = userEvent.setup();
    await user.click(runEditButton(fixture));
    fixture.detectChanges();
    expect(onRunEdit).toHaveBeenCalled();
    expect(hasText(fixture, "Running…")).toBe(true);
    resolve();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(hasText(fixture, "Edit applied")).toBe(true);
    });
    await user.click(root(fixture).querySelector<HTMLButtonElement>("button.ui-cpc__link")!);
    fixture.detectChanges();
    expect(runEditButton(fixture)).toBeDefined();
  });

  it("sorts oldest first from the menu", async () => {
    const fixture = create();
    const user = userEvent.setup();
    await user.click(
      root(fixture).querySelector<HTMLButtonElement>('button[aria-label="Sort comments"]')!,
    );
    await vi.waitFor(
      () => {
        fixture.detectChanges();
        const oldest = Array.from(
          root(fixture).querySelectorAll<HTMLButtonElement>("[role='menuitemradio']"),
        ).find((item) => item.textContent?.includes("Oldest first"));
        expect(oldest).toBeDefined();
      },
      { interval: 5 },
    );
    const oldest = Array.from(
      root(fixture).querySelectorAll<HTMLButtonElement>("[role='menuitemradio']"),
    ).find((item) => item.textContent?.includes("Oldest first"))!;
    await user.click(oldest);
    fixture.detectChanges();
    const names = Array.from(root(fixture).querySelectorAll(".ui-cpc__name")).map((item) =>
      item.textContent?.trim(),
    );
    expect(names[0]).toBe("Theo Brandt");
  });

  it("resolves a comment and strikes it through", async () => {
    const fixture = create();
    const user = userEvent.setup();
    const resolve = root(fixture).querySelector<HTMLButtonElement>(
      'button[aria-label="Resolve comment"]',
    )!;
    await user.click(resolve);
    fixture.detectChanges();
    expect(root(fixture).querySelectorAll('button[aria-label="Reopen comment"]').length).toBe(1);
    expect(resolve.closest(".ui-cpc__item")?.getAttribute("data-resolved")).toBe("true");
  });

  it("adds a comment at the top from the composer", async () => {
    const fixture = create();
    const added = vi.fn();
    fixture.componentInstance.onAdd.subscribe(added);
    const user = userEvent.setup();
    const field = root(fixture).querySelector<HTMLInputElement>(
      'input[aria-label="Add a comment"]',
    )!;
    await user.type(field, "Ship it Friday");
    await user.click(
      root(fixture).querySelector<HTMLButtonElement>('button[aria-label="Send comment"]')!,
    );
    fixture.detectChanges();
    expect(added).toHaveBeenCalled();
    expect(hasText(fixture, "Ship it Friday")).toBe(true);
    expect(field.value).toBe("");
  });
});
