import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryPanel, type Memory } from "./memory-panel";

const MEMORIES: Memory[] = [
  {
    id: "ts",
    text: "Prefers TypeScript examples",
    category: "Preferences",
    source: "From chat",
    date: "Oct 12",
  },
  {
    id: "role",
    text: "Product designer and developer",
    category: "Work",
    source: "From chat",
    date: "Sep 28",
  },
  {
    id: "fin",
    text: "Redesigning a fintech onboarding flow",
    category: "Projects",
    source: "From chat",
    date: "Oct 11",
    paused: true,
  },
];

function create(memories: Memory[] = MEMORIES) {
  const fixture = TestBed.createComponent(MemoryPanel);
  fixture.componentRef.setInput("memories", memories);
  document.body.append(fixture.nativeElement);
  fixture.detectChanges();
  return fixture;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("MemoryPanel", () => {
  it("groups memories, shows counts and filters by category", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[role="group"][aria-labelledby]')).not.toBeNull();
    expect(root.querySelector(".ui-mpc__count")?.textContent).toBe("3");
    const chips = root.querySelector(".ui-mpc__chips") as HTMLElement;
    const all = chips.querySelector('[value="all"]') as HTMLElement;
    expect(all.getAttribute("aria-checked")).toBe("true");
    expect(root.textContent).toContain("Prefers TypeScript examples");

    const sections = [...root.querySelectorAll<HTMLElement>(".ui-mpc__fold[aria-label]")];
    expect(sections.map((section) => section.getAttribute("aria-label"))).toEqual([
      "Preferences",
      "Work",
      "Projects",
    ]);
    expect(sections.every((section) => section.hasAttribute("data-open"))).toBe(true);

    const projects = [...chips.querySelectorAll<HTMLElement>('[role="radio"]')].find((radio) =>
      radio.textContent?.includes("Projects"),
    ) as HTMLElement;
    await user.click(projects);
    fixture.detectChanges();

    expect(projects.getAttribute("aria-checked")).toBe("true");
    expect(sections[0]).not.toHaveAttribute("data-open");
    expect(sections[0]).toHaveAttribute("inert");
    expect(sections[2]).toHaveAttribute("data-open");
  });

  it("moves between category chips with the arrow keys", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const chips = fixture.nativeElement.querySelector(".ui-mpc__chips") as HTMLElement;
    const all = chips.querySelector('[value="all"]') as HTMLElement;
    all.focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();

    const preferences = [...chips.querySelectorAll<HTMLElement>('[role="radio"]')].find((radio) =>
      radio.textContent?.includes("Preferences"),
    ) as HTMLElement;
    expect(preferences.getAttribute("aria-checked")).toBe("true");
    expect(preferences).toHaveFocus();
  });

  it("toggles memory off with the switch and unfolds the note", async () => {
    const user = userEvent.setup();
    const onEnabledChange = vi.fn();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const onEnabledChangeSub = fixture.componentInstance.onEnabledChange.subscribe(onEnabledChange);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const toggle = root.querySelector('[role="switch"]') as HTMLElement;
    expect(toggle.getAttribute("aria-checked")).toBe("true");

    await user.click(toggle);
    fixture.detectChanges();

    expect(onEnabledChange).toHaveBeenCalledWith(false);
    expect(toggle.getAttribute("aria-checked")).toBe("false");
    expect(root.querySelector(".ui-mpc")).toHaveAttribute("data-off");
    const note = root.querySelector(`#${toggle.getAttribute("aria-controls")}`) as HTMLElement;
    expect(note).toHaveAttribute("data-open");
    expect(note).not.toHaveAttribute("inert");
    expect(root.textContent).toContain("won't use or save memories");
    onEnabledChangeSub.unsubscribe();
  });

  it("edits a memory with Enter and reports it", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const sub = fixture.componentInstance.onEdit.subscribe(onEdit);
    const root = fixture.nativeElement as HTMLElement;

    await user.click(
      root.querySelector('[aria-label="Edit “Prefers TypeScript examples”"]') as HTMLElement,
    );
    fixture.detectChanges();
    const field = root.querySelector('[aria-label="Edit memory"]') as HTMLTextAreaElement;
    await user.clear(field);
    await user.type(field, "Prefers TypeScript with strict mode");
    await user.keyboard("{Enter}");
    fixture.detectChanges();

    expect(onEdit).toHaveBeenCalledWith({
      id: "ts",
      text: "Prefers TypeScript with strict mode",
    });
    expect(root.textContent).toContain("Prefers TypeScript with strict mode");
    expect(root.querySelector('[aria-label="Edit memory"]')).toBeNull();
    sub.unsubscribe();
  });

  it("cancels an edit with Escape", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const sub = fixture.componentInstance.onEdit.subscribe(onEdit);
    const root = fixture.nativeElement as HTMLElement;

    await user.click(
      root.querySelector('[aria-label="Edit “Prefers TypeScript examples”"]') as HTMLElement,
    );
    fixture.detectChanges();
    await user.type(root.querySelector('[aria-label="Edit memory"]') as HTMLElement, " more");
    await user.keyboard("{Escape}");
    fixture.detectChanges();

    expect(onEdit).not.toHaveBeenCalled();
    expect(root.querySelector('[aria-label="Edit memory"]')).toBeNull();
    expect(root.textContent).toContain("Prefers TypeScript examples");
    sub.unsubscribe();
  });

  it("forgets a memory and brings it back with Undo", async () => {
    const user = userEvent.setup();
    const onForget = vi.fn();
    const onRestore = vi.fn();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const subA = fixture.componentInstance.onForget.subscribe(onForget);
    const subB = fixture.componentInstance.onRestore.subscribe(onRestore);
    const root = fixture.nativeElement as HTMLElement;

    await user.click(
      root.querySelector('[aria-label="Forget “Prefers TypeScript examples”"]') as HTMLElement,
    );
    expect(onForget).toHaveBeenCalledWith("ts");

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector('[aria-label="Undo"]')).toBeNull();
      expect(
        root.querySelector(".ui-mpc__action--undo") ?? root.querySelector(".ui-mpc__action"),
      ).not.toBeNull();
    });
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector(".ui-mpc__action--undo")).not.toBeNull();
    });
    expect(
      [...root.querySelectorAll(".ui-mpc__text")].some(
        (node) => node.textContent === "Prefers TypeScript examples",
      ),
    ).toBe(false);
    expect(root.textContent).toContain("Forgot");

    await user.click(root.querySelector(".ui-mpc__action--undo") as HTMLElement);
    fixture.detectChanges();

    expect(onRestore).toHaveBeenCalledWith(expect.objectContaining({ id: "ts" }));
    expect(
      [...root.querySelectorAll(".ui-mpc__text")].some(
        (node) => node.textContent === "Prefers TypeScript examples",
      ),
    ).toBe(true);
    expect(root.querySelector(".ui-mpc__action--undo")).toBeNull();
    subA.unsubscribe();
    subB.unsubscribe();
  });

  it("adds a memory with the category of the new row", async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    fixture.componentRef.setInput("categories", ["Preferences", "Work", "Projects"]);
    const sub = fixture.componentInstance.onAdd.subscribe(onAdd);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    await user.click(root.querySelector(".ui-mpc__add") as HTMLElement);
    fixture.detectChanges();
    await user.type(
      root.querySelector('[aria-label="New memory"]') as HTMLElement,
      "Ships on Fridays",
    );
    const cats = root.querySelector(".ui-mpc__cats") as HTMLElement;
    const projects = [...cats.querySelectorAll<HTMLElement>('[role="radio"]')].find((radio) =>
      radio.textContent?.includes("Projects"),
    ) as HTMLElement;
    await user.click(projects);
    await user.click(
      [...root.querySelectorAll<HTMLElement>(".ui-mpc__text-btn")].find(
        (button) => button.textContent?.trim() === "Save",
      ) as HTMLElement,
    );
    fixture.detectChanges();

    expect(onAdd).toHaveBeenCalledWith(
      expect.objectContaining({
        text: "Ships on Fridays",
        category: "Projects",
        source: "You added",
      }),
    );
    expect(root.textContent).toContain("Ships on Fridays");
    expect(
      (root.querySelector('[aria-label="New memory"]') as HTMLElement).closest(".ui-mpc__fold"),
    ).toHaveAttribute("inert");
    sub.unsubscribe();
  });

  it("keeps Save disabled until the new memory has text", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    await user.click(root.querySelector(".ui-mpc__add") as HTMLElement);
    fixture.detectChanges();
    const save = [...root.querySelectorAll<HTMLElement>(".ui-mpc__text-btn")].find(
      (button) => button.textContent?.trim() === "Save",
    ) as HTMLElement;
    expect(save).toBeDisabled();

    await user.type(
      root.querySelector('[aria-label="New memory"]') as HTMLElement,
      "Ships on Fridays",
    );
    fixture.detectChanges();
    expect(save).toBeEnabled();
  });

  it("pauses a memory and keeps it in the count", async () => {
    const user = userEvent.setup();
    const onPause = vi.fn();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const sub = fixture.componentInstance.onPause.subscribe(onPause);
    const root = fixture.nativeElement as HTMLElement;

    await user.click(
      root.querySelector('[aria-label="Pause “Prefers TypeScript examples”"]') as HTMLElement,
    );
    fixture.detectChanges();

    expect(onPause).toHaveBeenCalledWith({ id: "ts", paused: true });
    expect(root.querySelector(".ui-mpc__count")?.textContent).toBe("3");
    expect(
      root.querySelector('[aria-label="Resume “Prefers TypeScript examples”"]'),
    ).not.toBeNull();
    expect(root.querySelector(".ui-mpc__item[data-memory=ts] .ui-mpc__tag")).toHaveAttribute(
      "data-on",
    );
    sub.unsubscribe();
  });

  it("folds the rows that do not match the search and shows the empty line", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    await user.click(root.querySelector(".ui-mpc__search-open") as HTMLElement);
    fixture.detectChanges();
    await user.type(root.querySelector('[aria-label="Search memories"]') as HTMLElement, "fintech");
    fixture.detectChanges();

    const rows = [...root.querySelectorAll<HTMLElement>(".ui-mpc__fold--row")];
    expect(rows.filter((row) => row.hasAttribute("data-open"))).toHaveLength(1);
    expect(rows.filter((row) => row.hasAttribute("inert"))).toHaveLength(2);
    expect(
      (root.querySelector(".ui-mpc__empty") as HTMLElement).parentElement?.parentElement,
    ).not.toHaveAttribute("data-open");

    await user.clear(root.querySelector('[aria-label="Search memories"]') as HTMLElement);
    await user.type(root.querySelector('[aria-label="Search memories"]') as HTMLElement, "zzz");
    fixture.detectChanges();

    expect(
      (root.querySelector(".ui-mpc__empty") as HTMLElement).parentElement?.parentElement,
    ).toHaveAttribute("data-open");
  });

  it("closes the search field with Escape", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    await user.click(root.querySelector(".ui-mpc__search-open") as HTMLElement);
    fixture.detectChanges();
    await user.type(
      root.querySelector('[aria-label="Search memories"]') as HTMLElement,
      "role{Escape}",
    );
    fixture.detectChanges();

    expect(root.querySelector(".ui-mpc__search")).toHaveAttribute("inert");
    expect(root.querySelector(".ui-mpc__filters")).not.toHaveAttribute("data-searching");
    expect((root.querySelector('[aria-label="Search memories"]') as HTMLInputElement).value).toBe(
      "",
    );
  });

  it("shows a tray action and swaps it for Undo after forgetting", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    fixture.componentRef.setInput("action", { label: "Export", onClick });
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    await user.click(root.querySelector(".ui-mpc__action") as HTMLElement);
    expect(onClick).toHaveBeenCalled();

    await user.click(
      root.querySelector('[aria-label="Forget “Product designer and developer”"]') as HTMLElement,
    );
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector(".ui-mpc__action--undo")).not.toBeNull();
    });
    expect(root.querySelector(".ui-mpc__action--label")).toBeNull();
  });

  it("counts paused memories in the caption", () => {
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    const caption = (root.querySelector(".ui-mpc__caption")?.textContent ?? "")
      .replace(/\s+/g, " ")
      .trim();
    expect(caption).toBe("3 memories · 1 paused");
  });

  it("names the pointed-at memory's category in the caption", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    await user.hover(root.querySelector(".ui-mpc__item[data-memory=ts]") as HTMLElement);
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector(".ui-mpc__caption")?.textContent).toContain(
        "Preferences · used in answers",
      );
    });
  });

  it("keeps the caption quiet while the panel is off", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    await user.click(root.querySelector('[role="switch"]') as HTMLElement);
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(root.querySelector(".ui-mpc__caption")?.textContent?.trim()).toBe("Memory is off");
    });
  });

  it("separates an empty list from an empty search", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const empty = create([]);

    expect(empty.nativeElement.querySelector(".ui-mpc__empty")?.textContent).toBe(
      "Nothing remembered yet",
    );

    const fixture = TestBed.createComponent(MemoryPanel);
    fixture.componentRef.setInput("memories", MEMORIES);
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    await user.click(root.querySelector(".ui-mpc__search-open") as HTMLElement);
    fixture.detectChanges();
    await user.type(root.querySelector('[aria-label="Search memories"]') as HTMLElement, "zzz");
    fixture.detectChanges();

    expect(root.querySelector(".ui-mpc__empty")?.textContent).toBe("No memory mentions “zzz”");
  });

  it("matches the search against the category as well as the text", async () => {
    const user = userEvent.setup();
    TestBed.configureTestingModule({ imports: [MemoryPanel] });
    const fixture = create();
    const root = fixture.nativeElement as HTMLElement;

    await user.click(root.querySelector(".ui-mpc__search-open") as HTMLElement);
    fixture.detectChanges();
    await user.type(
      root.querySelector('[aria-label="Search memories"]') as HTMLElement,
      "Projects",
    );
    fixture.detectChanges();

    const rows = [...root.querySelectorAll<HTMLElement>(".ui-mpc__fold--row")];
    expect(rows.filter((row) => row.hasAttribute("data-open"))).toHaveLength(1);
  });
});
