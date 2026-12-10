import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { CommitTrail } from "@danzatsu/agent-ui-blocks-angular/commit-trail";
import type { TrackAuthor, TrackCommit } from "@danzatsu/agent-ui-blocks-angular/commit-trail";

const MINUTE = 60_000;
const BASE = Date.now();

const CLAUDE: TrackAuthor = { name: "Claude", agent: true };
const TOMAS: TrackAuthor = { name: "Tomás Reyes" };
const KAI: TrackAuthor = { name: "Kai Brandt" };
const YUKI: TrackAuthor = { name: "Yuki Sato" };
const INES: TrackAuthor = { name: "Ines Okoro" };

const MAIN: TrackCommit[] = [
  {
    id: "0e8f2ad5",
    message: "Retry failed webhooks in `queue.ts`",
    author: CLAUDE,
    time: BASE - 3 * MINUTE,
    kind: "fix",
    files: 3,
    added: 72,
    removed: 11,
  },
  {
    id: "4ab73c19",
    message: "Add idempotency keys to refunds",
    author: INES,
    coAuthor: CLAUDE,
    time: BASE - 12 * MINUTE,
    kind: "feat",
    files: 4,
    added: 58,
    removed: 6,
  },
  {
    id: "9be20f11",
    message: "Merge `invoice-pdf` into `main`",
    author: TOMAS,
    time: BASE - 38 * MINUTE,
    commits: [
      {
        id: "d7a90c4e",
        message: "Render line items as a PDF table",
        author: CLAUDE,
        time: BASE - 41 * MINUTE,
        files: 4,
        added: 286,
        removed: 22,
      },
      {
        id: "53f1b8a0",
        message: "Embed fonts in invoice exports",
        author: TOMAS,
        coAuthor: CLAUDE,
        time: BASE - 43 * MINUTE,
        files: 3,
        added: 98,
        removed: 31,
      },
    ],
  },
  {
    id: "e02c6d97",
    message: "Fix rounding in `proration.ts`",
    author: KAI,
    time: BASE - 44 * MINUTE,
    kind: "fix",
    files: 2,
    added: 18,
    removed: 9,
  },
];

const INVOICE: TrackCommit[] = [
  {
    id: "d7a90c4e",
    message: "Render line items as a PDF table",
    author: CLAUDE,
    time: BASE - 41 * MINUTE,
    files: 4,
    added: 286,
    removed: 22,
  },
  {
    id: "53f1b8a0",
    message: "Embed fonts in invoice exports",
    author: TOMAS,
    coAuthor: CLAUDE,
    time: BASE - 43 * MINUTE,
    files: 3,
    added: 98,
    removed: 31,
  },
  {
    id: "2c81e4d9",
    message: "Add the PDF route in `routes.ts`",
    author: TOMAS,
    time: BASE - 46 * MINUTE,
    files: 2,
    added: 41,
    removed: 0,
  },
];

const TAX: TrackCommit[] = [
  {
    id: "1f9d3a6c",
    message: "Cache tax rates per region",
    author: CLAUDE,
    time: BASE - 51 * MINUTE,
    files: 3,
    added: 121,
    removed: 17,
  },
  {
    id: "c3a5e912",
    message: "Look up VAT by billing address",
    author: YUKI,
    time: BASE - 56 * MINUTE,
    files: 4,
    added: 164,
    removed: 8,
  },
];

const ROWS: Record<string, TrackCommit[]> = {
  main: MAIN,
  "invoice-pdf": INVOICE,
  "tax-rates": TAX,
};
const BRANCHES = ["main", "invoice-pdf", "tax-rates"];

const REFS: Record<string, string> = {
  "queue.ts": "src/webhooks/queue.ts",
  "invoice-pdf": "3 commits, merged by Tomás Reyes",
  "tax-rates": "2 commits, merged by Yuki Sato",
  "proration.ts": "src/billing/proration.ts",
  "routes.ts": "src/api/routes.ts",
};

@Component({
  selector: "dz-example",
  imports: [CommitTrail],
  template: `
    <dz-commit-trail
      [commits]="rows[branch()] ?? main"
      [branches]="branches"
      [branch]="branch()"
      (onBranchChange)="branch.set($event)"
      [refs]="refs"
      [hasMore]="true"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly branch = signal("main");
  protected readonly branches = BRANCHES;
  protected readonly refs = REFS;
  protected readonly rows = ROWS;
  protected readonly main = MAIN;
}
