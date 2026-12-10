import { TestBed, type ComponentFixture } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { DiffTimeline, type DiffEdit } from "./diff-timeline";

const edits: DiffEdit[] = [
  {
    at: 12,
    file: "components/hero.tsx",
    added: 44,
    removed: 2,
    diff: [
      { kind: "ctx", text: "export function Hero() {" },
      { kind: "del", text: "  return <h1>Old</h1>" },
      { kind: "add", text: "  return <h1>New</h1>" },
    ],
  },
  { at: 30, file: "components/hero.tsx", added: 6, removed: 0 },
  {
    at: 46,
    file: "app/page.tsx",
    added: 12,
    removed: 4,
    diff: [{ kind: "add", text: "import { Hero }" }],
  },
];

const agent = { id: "frontend", name: "Frontend agent" };

const root = (fixture: ComponentFixture<DiffTimeline>): HTMLElement =>
  fixture.nativeElement as HTMLElement;
const rows = (fixture: ComponentFixture<DiffTimeline>): HTMLElement[] => [
  ...root(fixture).querySelectorAll<HTMLElement>(".ui-dtlc__row"),
];
const tip = (fixture: ComponentFixture<DiffTimeline>): HTMLElement =>
  root(fixture).querySelector<HTMLElement>(".ui-dtlc__tip")!;
const group = (fixture: ComponentFixture<DiffTimeline>): HTMLElement =>
  root(fixture).querySelector<HTMLElement>(".ui-dtlc__main")!;
const status = (fixture: ComponentFixture<DiffTimeline>): string =>
  (root(fixture).querySelector(".ui-dtlc__status")?.textContent ?? "").replace(/\s+/g, " ").trim();

async function flush(fixture: ComponentFixture<unknown>): Promise<void> {
  await fixture.whenStable();
  fixture.detectChanges();
  fixture.detectChanges();
}

function mount(overrides: Record<string, unknown> = {}): ComponentFixture<DiffTimeline> {
  const fixture = TestBed.createComponent(DiffTimeline);
  fixture.componentRef.setInput("agent", agent);
  fixture.componentRef.setInput("edits", edits);
  for (const [key, value] of Object.entries(overrides)) {
    fixture.componentRef.setInput(key, value);
  }
  fixture.detectChanges();
  fixture.detectChanges();
  return fixture;
}

beforeEach(() => {
  TestBed.resetTestingModule();
});

describe("DiffTimeline", () => {
  it("starts as a waiting card with no rows until an edit arrives", () => {
    const fixture = mount({ edits: [], duration: 240, live: true, maxRows: 7 });
    const container = root(fixture);

    expect(status(fixture)).toBe("Waiting for the first edit…");
    const totals = container.querySelector(".ui-dtlc__totals")!;
    expect(totals.querySelector(".ui-dtlc__add")?.textContent).toBe("+0");
    expect(totals.querySelector(".ui-dtlc__del")?.textContent).toBe("−0");
    expect(
      (totals.querySelector(".ui-dtlc__across")?.textContent ?? "").replace(/\s+/g, " ").trim(),
    ).toBe("across 0 files");
    expect(rows(fixture)).toHaveLength(0);
    expect(
      (container.querySelector(".ui-dtlc__none")?.textContent ?? "").replace(/\s+/g, " ").trim(),
    ).toBe("Files show up here as the agent edits them");
    expect(container.querySelector(".ui-dtlc__dot")?.getAttribute("data-kind")).toBe("wait");
    expect(container.querySelector(".ui-dtlc__mark")?.hasAttribute("data-busy")).toBe(true);
  });

  it("lays every touched file on one axis and sums its visible lines", () => {
    const fixture = mount({ context: "PR #214", elapsed: 60, maxRows: 3 });
    const container = root(fixture);

    const totals = container.querySelector(".ui-dtlc__totals")!;
    expect(totals.querySelector(".ui-dtlc__add")?.textContent).toBe("+62");
    expect(totals.querySelector(".ui-dtlc__del")?.textContent).toBe("−6");
    expect(
      (totals.querySelector(".ui-dtlc__across")?.textContent ?? "").replace(/\s+/g, " ").trim(),
    ).toBe("across 2 files");
    expect(container.querySelectorAll(".ui-dtlc__path .ui-dtlc__file")).toHaveLength(2);
    expect(rows(fixture)).toHaveLength(2);
    expect(container.querySelector(".ui-dtlc__key[data-kind='net'] b")?.textContent).toBe("+56");
    expect(status(fixture)).not.toContain("Waiting for the first edit…");
  });

  it("keeps a file row for edits the run has not reached yet", () => {
    const fixture = mount({ elapsed: 20 });

    const names = [...root(fixture).querySelectorAll(".ui-dtlc__path .ui-dtlc__file")].map(
      (node) => node.textContent,
    );
    expect(names).toEqual(["hero.tsx"]);
    expect(rows(fixture)).toHaveLength(2);
    expect(rows(fixture)[1]).toHaveAttribute("aria-hidden", "true");
    const count = root(fixture).querySelector(".ui-dtlc__count")!;
    expect(count.querySelector("[data-kind='add'] .ui-dtlc__full")?.textContent).toBe("+44");
    expect(count.querySelector("[data-kind='del'] .ui-dtlc__full")?.textContent).toBe("−2");
    expect(status(fixture)).toBe("Done · 1 edit in 0:20");
  });

  it("steps through edits with the arrow keys, Home, End and closes with Escape", async () => {
    const user = userEvent.setup();
    const fixture = mount({ elapsed: 60 });

    group(fixture).focus();
    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(tip(fixture)).toHaveAttribute("data-open");
    expect(tip(fixture).textContent).toContain("app/page.tsx");
    expect(tip(fixture).textContent).toContain("0:46");

    await user.keyboard("{Home}");
    fixture.detectChanges();
    expect(tip(fixture).textContent).toContain("components/hero.tsx");
    expect(tip(fixture).textContent).toContain("0:12");
    expect(tip(fixture).textContent).toContain("44");
    expect(tip(fixture).textContent).toContain("+44");
    expect(tip(fixture).textContent).toContain("return <h1>New</h1>");

    await user.keyboard("{ArrowRight}");
    fixture.detectChanges();
    expect(tip(fixture).textContent).toContain("0:30");

    await user.keyboard("{End}");
    fixture.detectChanges();
    expect(tip(fixture).textContent).toContain("app/page.tsx");

    await user.keyboard("{Escape}");
    fixture.detectChanges();
    expect(tip(fixture)).not.toHaveAttribute("data-open");
    expect(tip(fixture).textContent).toBe("");
  });

  it("announces the file the agent is on while it writes", () => {
    const fixture = mount({ elapsed: 31, live: true });
    const container = root(fixture);

    expect(status(fixture)).toContain("Editing");
    expect(status(fixture)).toContain("components/");
    expect(status(fixture)).toContain("hero.tsx");
    expect(container.querySelector(".ui-dtlc__now")).not.toBeNull();
    expect(rows(fixture)[1]).not.toHaveAttribute("data-now");
  });

  it("shows a gap message instead of a chart dot when a finished run has no edits", () => {
    const fixture = mount({ edits: [], maxRows: 4 });
    const container = root(fixture);

    expect(
      (container.querySelector(".ui-dtlc__none")?.textContent ?? "").replace(/\s+/g, " ").trim(),
    ).toBe("No files changed");
    expect(container.querySelector(".ui-dtlc__key[data-kind='net'] b")?.textContent).toBe("+0");
    expect(status(fixture)).toBe("No edits");
    expect(container.querySelector(".ui-dtlc__dot")).toBeNull();
  });

  it("keeps a zero-line edit as a faint bin piece and a binary count", () => {
    const fixture = mount({
      edits: [{ at: 8, file: "README.md", added: 0, removed: 0 }],
      elapsed: 20,
    });
    const container = root(fixture);

    expect(container.querySelector(".ui-dtlc__piece[data-kind='bin']")).not.toBeNull();
    expect(container.querySelector(".ui-dtlc__bin")?.textContent).toBe("binary");
    expect(container.querySelector(".ui-dtlc__count [data-kind='add']")).toBeNull();
  });

  it("scrolls the file list once there are more files than rows", () => {
    const many: DiffEdit[] = Array.from({ length: 4 }, (_, index) => ({
      at: index * 10,
      file: `src/file-${index}.ts`,
      added: index + 1,
      removed: 0,
    }));
    const fixture = mount({ edits: many, elapsed: 60, maxRows: 2 });

    const scroll = root(fixture).querySelector(".ui-dtlc__scroll");
    expect(scroll).toHaveAttribute("data-more");
    expect(scroll).toHaveAttribute("role", "region");
    expect(scroll).toHaveAttribute("aria-label", "Files, 4");
    expect(rows(fixture)).toHaveLength(4);
  });

  it("marks a file's edits on the chart baseline while its row is hovered", () => {
    const fixture = mount({ elapsed: 60 });
    const container = root(fixture);

    const row = rows(fixture).find((node) => !node.hasAttribute("aria-hidden"));
    if (!row) throw new Error("expected a file row");
    row.dispatchEvent(new Event("pointerenter"));
    fixture.detectChanges();
    expect(container.querySelectorAll(".ui-dtlc__pin")).toHaveLength(2);
    expect(row).toHaveAttribute("data-on");
    expect(container.querySelector(".ui-dtlc__files")).toHaveAttribute("data-hover");

    row.dispatchEvent(new Event("pointerleave"));
    fixture.detectChanges();
    expect(container.querySelectorAll(".ui-dtlc__pin")).toHaveLength(0);
  });
});
