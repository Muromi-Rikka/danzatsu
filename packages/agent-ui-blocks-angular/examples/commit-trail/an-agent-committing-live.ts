import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { CommitTrail } from "@danzatsu/agent-ui-blocks-angular/commit-trail";
import type { TrackAuthor, TrackCommit } from "@danzatsu/agent-ui-blocks-angular/commit-trail";

const MINUTE = 60_000;
const BASE = Date.now();

const CLAUDE: TrackAuthor = { name: "Claude", agent: true };
const INES: TrackAuthor = { name: "Ines Okoro" };
const MARA: TrackAuthor = { name: "Mara Lind" };

const OLDER: TrackCommit[] = [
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
    id: "a41c7e2b",
    message: "Bump version in `package.json`",
    author: MARA,
    time: BASE - 26 * MINUTE,
    kind: "release",
    files: 2,
    added: 14,
    removed: 3,
    body: "Bumps the version and closes the 3.1 milestone.",
  },
];

@Component({
  selector: "dz-example",
  imports: [CommitTrail],
  template: `<dz-commit-trail [commits]="commits()" [refs]="refs" />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly refs = { "queue.ts": "src/webhooks/queue.ts" };
  protected readonly landed = signal(false);

  protected readonly commits = computed<TrackCommit[]>(() => [
    this.landed()
      ? {
          id: "0e8f2ad5",
          message: "Retry failed webhooks in `queue.ts`",
          author: CLAUDE,
          time: BASE,
          kind: "fix",
          files: 3,
          added: 72,
          removed: 11,
          body: "Up to five tries, 2s to 32s apart with a little jitter, then the event goes to the dead-letter queue.",
        }
      : {
          id: "pending-webhooks",
          message: "Retry failed webhooks in `queue.ts`",
          author: CLAUDE,
          pending: true,
        },
    ...OLDER,
  ]);

  constructor() {
    effect((onCleanup) => {
      const value = this.landed();
      const timer = window.setTimeout(() => this.landed.set(!value), value ? 4200 : 1800);
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}
