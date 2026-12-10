import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CommitTrail, type TrackCommit } from "./commit-trail";

const NOW = Date.UTC(2026, 4, 12, 12, 0);

const COMMITS: TrackCommit[] = [
  {
    id: "a41c7e2b",
    message: "Bump version in `package.json`",
    author: { name: "Mara Lind" },
    time: NOW - 26 * 60_000,
    tag: "v3.1",
    kind: "release",
    files: 2,
    added: 14,
    removed: 3,
    body: "Bumps the version and closes the 3.1 milestone.",
  },
  {
    id: "9be20f11",
    message: "Merge `invoice-pdf` into `main`",
    author: { name: "Tomás Reyes" },
    time: "2026-05-12T09:10:00Z",
    commits: [
      {
        id: "d7a90c4e",
        message: "Render line items as a PDF table",
        author: { name: "Claude", agent: true },
        added: 286,
        removed: 22,
      },
      {
        id: "53f1b8a0",
        message: "Embed fonts in invoice exports",
        author: { name: "Tomás Reyes" },
        coAuthor: { name: "Claude", agent: true },
        files: 3,
      },
    ],
  },
  {
    id: "e02c6d97",
    message: "Fix rounding in `proration.ts`",
    author: { name: "Kai Brandt" },
    kind: "fix",
    files: 2,
    added: 18,
    removed: 9,
    body: "Round half up, the way invoices do.",
  },
];

const noTime = (commits: TrackCommit[]): TrackCommit[] =>
  commits.map((commit) => ({ ...commit, time: undefined }));

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<CommitTrail> {
  const fixture = TestBed.createComponent(CommitTrail);
  fixture.componentRef.setInput("commits", COMMITS);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

function root(fixture: ComponentFixture<CommitTrail>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function buttonContaining(
  fixture: ComponentFixture<CommitTrail>,
  text: string | RegExp,
): HTMLButtonElement {
  const buttons = [...root(fixture).querySelectorAll<HTMLButtonElement>("button")];
  const matcher = typeof text === "string" ? null : text;
  const button = buttons.find((item) => {
    const label = (item.textContent ?? "").replace(/\s+/g, " ");
    return matcher ? matcher.test(label) : label.includes(text);
  });
  if (!button) throw new Error(`no button containing ${String(text)}`);
  return button;
}

function buttonNamed(
  fixture: ComponentFixture<CommitTrail>,
  name: string,
): HTMLButtonElement | null {
  return (
    [...root(fixture).querySelectorAll<HTMLButtonElement>("button")].find(
      (item) => item.getAttribute("aria-label") === name,
    ) ?? null
  );
}

async function flush(fixture: ComponentFixture<unknown>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("CommitTrail", () => {
  it("lists commits newest first on the branch's trail", () => {
    const fixture = mount({ commits: noTime(COMMITS.slice(0, 1)), branch: "main" });

    expect(root(fixture).querySelector("ol")?.getAttribute("aria-label")).toBe("Commits – main");
    expect(root(fixture).textContent).toContain("1 commit");
    const row = buttonContaining(fixture, /Bump version in package\.json/);
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(root(fixture).textContent).toContain("Release");
    expect(root(fixture).textContent).toContain("v3.1");
    expect(root(fixture).textContent).toContain("package.json");
    expect(root(fixture).textContent).toContain("– Mara Lind");
  });

  it("shows one line per commit, keeping merge branches folded until asked", () => {
    const fixture = mount({ commits: noTime([COMMITS[1]!]), branch: "main" });

    const row = buttonContaining(fixture, /Merge invoice-pdf into main/);
    expect(row).toHaveAttribute("aria-expanded", "false");
    expect(root(fixture).textContent).toContain(", 2 commits");
    expect(root(fixture).querySelector(".ui-cmtc__subs")).toHaveAttribute("inert");
    expect(root(fixture).querySelector(".ui-cmtc__wire")).not.toBeNull();
  });

  it("opens a commit for the author, hash and change", async () => {
    const user = userEvent.setup();
    const fixture = mount({ commits: noTime([COMMITS[2]!]), branch: "main" });

    const row = buttonContaining(fixture, /Fix rounding/);
    await user.click(row);
    fixture.detectChanges();

    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(root(fixture).textContent).toContain("Kai Brandt");
    expect(root(fixture).textContent).toContain("e02c6d9");
    expect(root(fixture).textContent).toContain("2 files");
    expect(root(fixture).textContent).toContain("+18");
    expect(root(fixture).textContent).toContain("−9");
    expect(root(fixture).textContent).toContain("Round half up, the way invoices do.");
    expect(buttonNamed(fixture, "Copy hash")).not.toBeNull();
  });

  it("folds a merge's branch open and its commits read on their own", async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const fixture = mount({ commits: [COMMITS[1]!], branch: "main" });
    fixture.componentInstance.onExpandedChange.subscribe(onExpandedChange);

    const row = buttonContaining(fixture, /Merge invoice-pdf into main/);
    const subs = root(fixture).querySelector(".ui-cmtc__subs");
    expect(subs).toHaveAttribute("inert");

    await user.click(row);
    fixture.detectChanges();

    expect(onExpandedChange).toHaveBeenCalledWith(["9be20f11"]);
    expect(row).toHaveAttribute("aria-expanded", "true");
    expect(subs).not.toHaveAttribute("inert");
    expect(subs).toHaveAttribute("data-open", "true");
    expect(root(fixture).textContent).toContain("Render line items as a PDF table");
  });

  it("opens a branch commit for its own author and diff", async () => {
    const user = userEvent.setup();
    const fixture = mount({
      commits: [COMMITS[1]!],
      branch: "main",
      defaultExpanded: ["9be20f11"],
    });

    const sub = buttonContaining(fixture, /Embed fonts in invoice exports/);
    await user.click(sub);
    fixture.detectChanges();

    expect(sub).toHaveAttribute("aria-expanded", "true");
    expect(root(fixture).textContent).toContain("Tomás Reyes");
    expect(root(fixture).textContent).toContain("with");
    expect(root(fixture).textContent).toContain("3 files");
  });

  it("walks commits with the arrow keys and closes with Escape", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const fixture = mount({
      commits: noTime([COMMITS[0]!, COMMITS[2]!]),
      branch: "main",
    });
    fixture.componentInstance.onOpenChange.subscribe(onOpenChange);

    await user.tab();
    expect(document.activeElement).toHaveAttribute("data-cmtc-row");

    await user.keyboard("{ArrowDown}");
    expect(document.activeElement).toHaveTextContent(/Fix rounding/);

    await user.keyboard("{Home}{ArrowDown}{Enter}");
    expect(onOpenChange).toHaveBeenCalledWith("e02c6d97");

    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenLastCalledWith(null);
  });

  it("folds the merge you are on with Escape", async () => {
    const user = userEvent.setup();
    const onExpandedChange = vi.fn();
    const fixture = mount({
      commits: [COMMITS[1]!],
      branch: "main",
      defaultExpanded: ["9be20f11"],
    });
    fixture.componentInstance.onExpandedChange.subscribe(onExpandedChange);

    await user.tab();
    await user.keyboard("{Escape}");
    expect(onExpandedChange).toHaveBeenCalledWith([]);
  });

  it("switches branches from the menu, by pointer and by keyboard", async () => {
    const user = userEvent.setup();
    const onBranchChange = vi.fn();
    const fixture = mount({
      commits: noTime([COMMITS[0]!]),
      branches: ["main", "invoice-pdf"],
    });
    fixture.componentInstance.onBranchChange.subscribe(onBranchChange);

    const switcher = buttonNamed(fixture, "Switch branch: main")!;
    await user.click(switcher);
    await flush(fixture);
    const menu = root(fixture).querySelector("[role='menu']");
    expect(menu).toHaveAttribute("aria-label", "Switch branch");
    const option = [...root(fixture).querySelectorAll("[role='menuitemradio']")].find((item) =>
      item.textContent?.includes("invoice-pdf"),
    ) as HTMLElement;
    await user.click(option);
    await flush(fixture);

    expect(onBranchChange).toHaveBeenCalledWith("invoice-pdf");
    expect(root(fixture).querySelector("[role='menu']")).toBeNull();

    await user.click(switcher);
    await flush(fixture);
    await user.keyboard("{Escape}");
    await flush(fixture);
    expect(root(fixture).querySelector("[role='menu']")).toBeNull();
    expect(document.activeElement).toBe(switcher);

    await user.keyboard("{ArrowDown}");
    await flush(fixture);
    expect(root(fixture).querySelector("[role='menu']")).not.toBeNull();
    await user.keyboard("{End}{Enter}");
    await flush(fixture);
    expect(onBranchChange).toHaveBeenLastCalledWith("invoice-pdf");
  });

  it("shows a pending commit as a running marker, not a button", () => {
    const fixture = mount({
      commits: [
        {
          id: "p1",
          message: "Retry failed webhooks",
          author: { name: "Claude", agent: true },
          pending: true,
        },
        {
          id: "p0",
          message: "Add idempotency keys to refunds",
          author: { name: "Ines Okoro" },
          time: NOW - 14 * 60_000,
        },
      ],
      branch: "main",
    });

    const pendingButton = [...root(fixture).querySelectorAll("button")].find((item) =>
      (item.textContent ?? "").includes("Retry failed webhooks"),
    );
    expect(pendingButton).toBeUndefined();
    expect(root(fixture).textContent).toContain("Committing");
    expect(root(fixture).querySelector(".ui-cmtc__marker[data-kind='running']")).not.toBeNull();
    expect(root(fixture).querySelector(".ui-cmtc__slice")).not.toBeNull();
    expect(root(fixture).querySelector("[role='status']")).toHaveTextContent("");
  });

  it("copies a commit hash", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    const fixture = mount({
      commits: noTime([COMMITS[2]!]),
      branch: "main",
      defaultOpen: "e02c6d97",
    });

    const copy = buttonNamed(fixture, "Copy hash")!;
    await user.click(copy);
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledWith("e02c6d97");
    expect(copy).toHaveAttribute("data-done", "");
    expect(copy).toHaveAccessibleName("Copied");
    Reflect.deleteProperty(navigator, "clipboard");
  });

  it("marks a trail that runs on as having more commits", () => {
    const fixture = mount({ commits: noTime(COMMITS.slice(0, 1)), branch: "main", hasMore: true });

    expect(root(fixture).querySelector(".ui-cmtc__list")).toHaveAttribute("data-more", "true");
  });

  it("says the trail is empty", () => {
    const fixture = mount({ commits: [], branch: "main" });

    expect(root(fixture).textContent).toContain("No commits yet");
    expect(root(fixture).textContent).toContain("0 commits");
  });
});
