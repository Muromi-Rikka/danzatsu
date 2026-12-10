import { TestBed } from "@angular/core/testing";
import { describe, expect, it, vi } from "vitest";
import userEvent from "@testing-library/user-event";
import { ConflictRadar, type WatchAgent, type WatchFile } from "./conflict-radar";

const agents: WatchAgent[] = [
  { id: "mara", name: "Mara", model: "Opus 5.5 · fix/cart", status: "running" },
  { id: "ivo", name: "Ivo", model: "Grok 5 · feat/tax", status: "done" },
];

const files: WatchFile[] = [
  {
    path: "src/cart.ts",
    edits: [
      { agentId: "mara", lines: [10, 24], summary: "Reuse the total helper", active: true },
      { agentId: "ivo", lines: [18, 30], summary: "Inline the tax call" },
    ],
  },
  { path: "src/nav.ts", edits: [{ agentId: "ivo", lines: [2, 8] }] },
  { path: "package.json", edits: [] },
];

const idle = agents.map((agent) => Object.assign({}, agent, { status: "done" as const }));

function must<T>(value: T | null | undefined): T {
  if (value == null) throw new Error("Expected the element to exist");
  return value;
}

function draw(
  extra: {
    agents?: WatchAgent[];
    files?: WatchFile[];
    resolved?: Record<string, string>;
  } = {},
) {
  TestBed.configureTestingModule({ imports: [ConflictRadar] });
  const fixture = TestBed.createComponent(ConflictRadar);
  fixture.componentRef.setInput("agents", extra.agents ?? agents);
  fixture.componentRef.setInput("files", extra.files ?? files);
  if (extra.resolved !== undefined) fixture.componentRef.setInput("resolved", extra.resolved);
  fixture.detectChanges();
  return fixture;
}

describe("ConflictRadar", () => {
  it("puts the open conflict before the running agents in the merge", () => {
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[role="table"][aria-label="Files by agent"]')).toBeTruthy();
    const merge = root.querySelector<HTMLButtonElement>(".ui-crc__merge");
    expect(merge?.textContent?.trim()).toBe("1 conflict to settle");
    expect(merge?.disabled).toBe(true);
    expect(merge?.hasAttribute("data-ready")).toBe(false);
    expect(root.querySelector(".ui-crc__calm")?.textContent ?? "").not.toContain(
      "1 conflict to settle",
    );
  });

  it("watches the agents while nothing overlaps", () => {
    const fixture = draw({ files: files.map((file) => ({ path: file.path, edits: [] })) });
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".ui-crc__calm")?.textContent).toContain(
      "Watching 1 agent for overlaps",
    );
    expect(root.querySelector<HTMLButtonElement>(".ui-crc__merge")?.textContent?.trim()).toBe(
      "Waiting for 1 agent",
    );
    expect(root.querySelector<HTMLButtonElement>(".ui-crc__merge")?.disabled).toBe(true);
  });

  it("offers the merge once every conflict is settled", () => {
    const fixture = draw({ agents: idle, resolved: { "src/cart.ts": "ivo" } });
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".ui-crc__ptitle")?.textContent?.trim()).toBe("Settled");
    expect(root.querySelector(".ui-crc__where")?.textContent?.replace(/\s+/g, " ").trim()).toBe(
      "cart.ts · lines 10–30",
    );
    expect(root.querySelector<HTMLButtonElement>(".ui-crc__merge")?.textContent?.trim()).toBe(
      "Merge 2 branches",
    );
    expect(root.querySelector<HTMLButtonElement>(".ui-crc__merge")?.disabled).toBe(false);
  });

  it("says nothing changed when no agent touched a file", () => {
    const fixture = draw({
      agents: idle,
      files: files.map((file) => ({ path: file.path, edits: [] })),
    });
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".ui-crc__calm")?.textContent).toContain("No changes yet");
    expect(root.querySelector<HTMLButtonElement>(".ui-crc__merge")?.textContent?.trim()).toBe(
      "Nothing to merge",
    );
    expect(root.querySelector<HTMLButtonElement>(".ui-crc__merge")?.disabled).toBe(true);
  });

  it("keeps untouched files plain rows and names the conflict in the file column", () => {
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const clean = root.querySelector<HTMLElement>('.ui-crc__row[data-state="clean"]');
    expect(clean?.tagName).toBe("DIV");
    expect(clean?.querySelector(".ui-crc__fname")?.textContent).toBe("nav.ts");
    const row = root.querySelector<HTMLElement>('.ui-crc__row[data-state="conflict"]');
    expect(row?.tagName).toBe("BUTTON");
    expect(row?.querySelector(".ui-crc__sr")?.textContent).toBe("Conflict: ");
    expect(row?.getAttribute("aria-pressed")).toBe("true");
  });

  it("describes each bar with its lines, the writing state and who it overlaps", () => {
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const tips = root.querySelectorAll<HTMLElement>(".ui-crc__tip");
    const mara = must(tips[0]);
    expect(mara.querySelector(".ui-crc__tipstate")?.textContent).toBe("Writing…");
    expect(mara.querySelector(".ui-crc__tipmeta")?.textContent).toBe("Lines 10–24 · overlaps Ivo");
    const ivo = must(tips[1]);
    expect(ivo.querySelector(".ui-crc__tipstate")?.textContent).toBe("Conflict");
    expect(ivo.querySelector(".ui-crc__tipmeta")?.textContent).toBe("Lines 18–30 · overlaps Mara");
    const single = must(tips[2]);
    expect(single.querySelector(".ui-crc__tipstate")?.textContent).toBe("Changed");
    expect(single.querySelector(".ui-crc__tipmeta")?.textContent).toBe("Lines 2–8");
    expect(root.querySelector(".ui-crc__bar-s[data-active]")).toBeTruthy();
  });

  it("shows the first conflict's ways without a press and focuses the pressed row", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    const ways = root.querySelector('[role="radiogroup"]');
    expect(ways?.getAttribute("aria-label")).toBe("Ways to settle src/cart.ts");
    expect(ways?.querySelectorAll('[role="radio"]').length).toBe(2);
    const row = must(
      root.querySelector<HTMLButtonElement>('button.ui-crc__row[data-state="conflict"]'),
    );
    await user.click(row);
    fixture.detectChanges();
    expect(row.getAttribute("aria-pressed")).toBe("true");
    expect(root.querySelector(".ui-crc__ptitle")?.textContent?.trim()).toBe("Pick a way");
  });

  it("keeps the picked way and fades the other one", async () => {
    const user = userEvent.setup();
    const fixture = draw({ agents: idle, resolved: { "src/cart.ts": "mara" } });
    const root = fixture.nativeElement as HTMLElement;
    const row = must(root.querySelector<HTMLButtonElement>('.ui-crc__row[data-state="settled"]'));
    expect(row.querySelector(".ui-crc__sr")?.textContent).toBe("Settled: ");
    expect(root.querySelector('.ui-crc__bar-s[data-role="kept"]')).toBeTruthy();
    expect(root.querySelector('.ui-crc__bar-s[data-role="lost"]')).toBeTruthy();
    await user.click(row);
    fixture.detectChanges();
    const ways = must(root.querySelector('[role="radiogroup"]'));
    expect(root.querySelector(".ui-crc__ptitle")?.textContent?.trim()).toBe("Settled");
    expect(ways.querySelector('[role="radio"][aria-checked="true"]')?.textContent).toContain(
      "Mara",
    );
    const ivo = must(ways.querySelector<HTMLElement>('[role="radio"][aria-checked="false"]'));
    expect(ivo.textContent).toContain("Ivo");
    expect(ivo.hasAttribute("data-lost")).toBe(true);
    expect(ways.querySelector(".ui-crc__kept")?.textContent).toContain("Kept");
    const merge = must(root.querySelector<HTMLButtonElement>(".ui-crc__merge"));
    expect(merge.textContent?.trim()).toBe("Merge 2 branches");
    expect(merge.hasAttribute("data-ready")).toBe(true);
    const onMerge = vi.fn();
    fixture.componentInstance.onMerge.subscribe(onMerge);
    await user.click(merge);
    expect(onMerge).toHaveBeenCalledTimes(1);
  });

  it("falls back to each way's line range when it has no sentence", async () => {
    const user = userEvent.setup();
    const fixture = draw();
    const root = fixture.nativeElement as HTMLElement;
    await user.click(
      must(root.querySelector<HTMLButtonElement>('button.ui-crc__row[data-state="conflict"]')),
    );
    fixture.detectChanges();
    const ways = must(root.querySelector('[role="radiogroup"]'));
    expect(ways.querySelectorAll('[role="radio"]').length).toBe(2);
    expect(
      [...root.querySelectorAll(".ui-crc__summary")].filter((summary) =>
        (summary.textContent ?? "").startsWith("Changes "),
      ).length,
    ).toBe(0);
    const ivo = must(
      [...ways.querySelectorAll<HTMLElement>('[role="radio"]')].find(
        (radio) =>
          (radio.textContent ?? "").includes("Ivo") &&
          (radio.textContent ?? "").includes("Inline the tax call"),
      ),
    );
    await user.click(ivo);
    fixture.detectChanges();
    expect(ivo.getAttribute("aria-checked")).toBe("true");
  });

  it("settles itself when resolved is left out", async () => {
    const user = userEvent.setup();
    const fixture = draw({ agents: idle });
    const root = fixture.nativeElement as HTMLElement;
    const ivo = must(
      [...root.querySelectorAll<HTMLElement>('[role="radio"]')].find((radio) =>
        radio.textContent?.includes("Inline the tax call"),
      ),
    );
    await user.click(ivo);
    fixture.detectChanges();
    expect(root.querySelector('.ui-crc__row[data-state="settled"]')).toBeTruthy();
    const merge = root.querySelector<HTMLButtonElement>(".ui-crc__merge");
    expect(merge?.textContent?.trim()).toBe("Merge 2 branches");
    expect(merge?.disabled).toBe(false);
    expect(root.querySelector('.ui-crc__bar-s[data-role="kept"]')).toBeTruthy();
    expect(root.querySelector('.ui-crc__bar-s[data-role="lost"]')).toBeTruthy();
  });

  it("counts files, open conflicts and kept picks per agent", () => {
    const fixture = draw({ resolved: { "src/cart.ts": "ivo" } });
    const root = fixture.nativeElement as HTMLElement;
    const heads = root.querySelectorAll<HTMLElement>(".ui-crc__head");
    const mara = must(heads[0]);
    const ivo = must(heads[1]);
    expect(mara.querySelector('[data-kpi="files"]')?.textContent?.trim()).toBe("1File");
    expect(mara.querySelector('[data-kpi="conflicts"]')?.textContent?.trim()).toBe("0Conflicts");
    expect(mara.querySelector('[data-kpi="conflicts"]')?.getAttribute("data-zero")).toBe("true");
    expect(ivo.querySelector('[data-kpi="files"]')?.textContent?.trim()).toBe("2Files");
    expect(ivo.querySelector('[data-kpi="kept"]')?.textContent?.trim()).toBe("1Kept");
    expect(mara.querySelector(".ui-crc__kpimodel")?.textContent).toBe("Opus 5.5 · fix/cart");
    expect(mara.querySelector(".ui-crc__kpistate")?.textContent).toBe("Working");
    expect(ivo.querySelector(".ui-crc__kpistate")?.textContent).toBe("Done");
  });
});
