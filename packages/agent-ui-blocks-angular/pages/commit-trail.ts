import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { CommitTrail } from "@danzatsu/agent-ui-blocks-angular/commit-trail";
import type { TrackAuthor, TrackCommit } from "@danzatsu/agent-ui-blocks-angular/commit-trail";

const MINUTE = 60_000;
const CLAUDE: TrackAuthor = { name: "Claude", agent: true };
const MARA: TrackAuthor = { name: "Mara Lind" };
const TOMAS: TrackAuthor = { name: "Tomás Reyes" };
const KAI: TrackAuthor = { name: "Kai Brandt" };
const YUKI: TrackAuthor = { name: "Yuki Sato" };
const INES: TrackAuthor = { name: "Ines Okoro" };

interface Row {
  id: string;
  message: string;
  author: TrackAuthor;
  offset: number;
  extra?: Partial<TrackCommit>;
}

const OLD: Row[] = [
  {
    id: "a41c7e2b",
    message: "Bump version in `package.json`",
    author: MARA,
    offset: 26,
    extra: {
      kind: "release",
      files: 2,
      added: 14,
      removed: 3,
      body: "Bumps the version and closes the 3.1 milestone.",
    },
  },
  {
    id: "9be20f11",
    message: "Merge `invoice-pdf` into `main`",
    author: TOMAS,
    offset: 38,
    extra: {
      commits: [
        {
          id: "d7a90c4e",
          message: "Render line items as a PDF table",
          author: CLAUDE,
          time: 41 * MINUTE,
          files: 4,
          added: 286,
          removed: 22,
          body: "Columns size to the longest amount; long descriptions wrap inside their cell.",
        },
        {
          id: "53f1b8a0",
          message: "Embed fonts in invoice exports",
          author: TOMAS,
          coAuthor: CLAUDE,
          time: 43 * MINUTE,
          files: 3,
          added: 98,
          removed: 31,
        },
        {
          id: "2c81e4d9",
          message: "Add the PDF route in `routes.ts`",
          author: TOMAS,
          time: 46 * MINUTE,
          files: 2,
          added: 41,
          removed: 0,
        },
      ],
    },
  },
  {
    id: "e02c6d97",
    message: "Fix rounding in `proration.ts`",
    author: KAI,
    offset: 44,
    extra: {
      kind: "fix",
      files: 2,
      added: 18,
      removed: 9,
      body: "Prorations now round half to even, so a mid-month upgrade never charges a cent too much.",
    },
  },
  {
    id: "7c4be5f3",
    message: "Merge `tax-rates` into `main`",
    author: YUKI,
    offset: 48,
    extra: {
      commits: [
        {
          id: "1f9d3a6c",
          message: "Cache tax rates per region",
          author: CLAUDE,
          time: 51 * MINUTE,
          files: 3,
          added: 121,
          removed: 17,
        },
        {
          id: "c3a5e912",
          message: "Look up VAT by billing address",
          author: YUKI,
          time: 56 * MINUTE,
          files: 4,
          added: 164,
          removed: 8,
        },
      ],
    },
  },
];

const FRESH: Row[] = [
  {
    id: "0e8f2ad5",
    message: "Retry failed webhooks in `queue.ts`",
    author: CLAUDE,
    offset: 0,
    extra: {
      kind: "fix",
      files: 3,
      added: 72,
      removed: 11,
      body: "Up to five tries, 2s to 32s apart with a little jitter, then the event goes to the dead-letter queue.",
    },
  },
  {
    id: "4ab73c19",
    message: "Add idempotency keys to refunds",
    author: INES,
    offset: 0,
    extra: { kind: "feat", coAuthor: CLAUDE, files: 4, added: 58, removed: 6 },
  },
];

const BRANCH_ROWS: Record<string, Row[]> = {
  "invoice-pdf": [
    {
      id: "d7a90c4e",
      message: "Render line items as a PDF table",
      author: CLAUDE,
      offset: 41,
      extra: { files: 4, added: 286, removed: 22 },
    },
    {
      id: "53f1b8a0",
      message: "Embed fonts in invoice exports",
      author: TOMAS,
      offset: 43,
      extra: { coAuthor: CLAUDE, files: 3, added: 98, removed: 31 },
    },
    {
      id: "2c81e4d9",
      message: "Add the PDF route in `routes.ts`",
      author: TOMAS,
      offset: 46,
      extra: { files: 2, added: 41, removed: 0 },
    },
  ],
  "tax-rates": [
    {
      id: "1f9d3a6c",
      message: "Cache tax rates per region",
      author: CLAUDE,
      offset: 51,
      extra: { files: 3, added: 121, removed: 17 },
    },
    {
      id: "c3a5e912",
      message: "Look up VAT by billing address",
      author: YUKI,
      offset: 56,
      extra: { files: 4, added: 164, removed: 8 },
    },
  ],
};

const REFS: Record<string, string> = {
  "queue.ts": "src/webhooks/queue.ts",
  "package.json": "3.0.4 → 3.1.0",
  "invoice-pdf": "3 commits, merged by Tomás Reyes",
  "tax-rates": "2 commits, merged by Yuki Sato",
  main: "the default branch",
  "proration.ts": "src/billing/proration.ts",
  "routes.ts": "src/api/routes.ts",
};

const STEPS: readonly [number, boolean, number][] = [
  [0, false, 1600],
  [1, true, 2800],
  [1, false, 4200],
  [2, true, 2800],
  [2, false, 7000],
];

const BRANCHES = ["main", "invoice-pdf", "tax-rates"];

function reduced(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function toCommit(row: Row, base: number): TrackCommit {
  return {
    id: row.id,
    message: row.message,
    author: row.author,
    time: base - row.offset * MINUTE,
    ...row.extra,
  };
}

function branchOf(rows: Row[], base: number): TrackCommit[] {
  return rows.map((row) => {
    const commit = toCommit(row, base);
    commit.commits = row.extra?.commits?.map((sub) =>
      Object.assign({}, sub, { time: typeof sub.time === "number" ? base - sub.time : sub.time }),
    );
    return commit;
  });
}

@Component({
  selector: "dz-page",
  imports: [CommitTrail],
  template: `
    <div
      (pointerdown)="stop()"
      (keydown)="stop()"
      (focusin)="focused.set(true)"
      (focusout)="leave($event)"
    >
      <dz-commit-trail
        [commits]="commits()"
        [branches]="branches"
        [branch]="branch()"
        (onBranchChange)="changeBranch($event)"
        [open]="open()"
        (onOpenChange)="open.set($event)"
        [defaultExpanded]="expanded"
        [refs]="refs"
        [hasMore]="true"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  protected readonly base = Date.now();
  protected readonly step = signal(this.bare || !reduced() ? 0 : STEPS.length - 1);
  protected readonly focused = signal(false);
  protected readonly stopped = signal(false);
  protected readonly branch = signal("main");
  protected readonly open = signal<string | null>(null);
  protected readonly branches = BRANCHES;
  protected readonly expanded = ["9be20f11"];
  protected readonly refs = REFS;

  protected readonly commits = computed<TrackCommit[]>(() => {
    const [count, pending] = STEPS[this.step()] ?? STEPS[0]!;
    const fresh = FRESH.slice(0, count)
      .toReversed()
      .map((row, index) => {
        const commit = toCommit(row, this.base - (11 + index * 3) * MINUTE);
        commit.pending = index === 0 && pending;
        return commit;
      });
    return this.branch() === "main"
      ? [...fresh, ...branchOf(OLD, this.base)]
      : branchOf(BRANCH_ROWS[this.branch()] ?? [], this.base);
  });

  protected changeBranch(next: string): void {
    this.branch.set(next);
    this.open.set(null);
    this.step.set(next === "main" && !reduced() ? 0 : STEPS.length - 1);
  }

  constructor() {
    effect((onCleanup) => {
      if (
        this.bare ||
        this.stopped() ||
        this.focused() ||
        this.branch() !== "main" ||
        this.open() !== null
      ) {
        return;
      }
      if (reduced()) return;
      const delay = (STEPS[this.step()] ?? STEPS[0]!)[2];
      const timer = window.setTimeout(() => {
        if (this.stopped()) return;
        this.step.update((value) => (value === STEPS.length - 1 ? 0 : value + 1));
      }, delay);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected stop(): void {
    this.stopped.set(true);
  }

  protected leave(event: FocusEvent): void {
    const next = event.relatedTarget;
    const host = event.currentTarget as HTMLElement | null;
    if (!host || !(next instanceof Node) || !host.contains(next)) this.focused.set(false);
  }
}
