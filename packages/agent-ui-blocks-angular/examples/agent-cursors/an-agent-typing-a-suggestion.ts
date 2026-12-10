import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { AgentCursors } from "@danzatsu/agent-ui-blocks-angular/agent-cursors";
import type { CursorAgent, CursorBlock } from "@danzatsu/agent-ui-blocks-angular/agent-cursors";

const AGENTS = [{ id: "writer", name: "Writer" }] as const;

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "The Friday note" },
  {
    id: "brief",
    text: "Pulse sends your team one short brief, written from the work itself",
  },
];

const INSERT = " – one page, every Friday";

@Component({
  selector: "dz-example",
  imports: [AgentCursors],
  template: `
    <ng-template #mark>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 2.6 13.9 8l5.5-1.9-3.4 4.4 4.4 3.4-5.5 1.9.1 5.7-3.9-4.1-4 4 .3-5.7L2.4 14l4.3-3.5L3.4 6l5.5 2z"
          fill="currentColor"
        />
      </svg>
    </ng-template>
    <dz-agent-cursors
      title="Product / Launches"
      [agents]="agents()"
      [blocks]="blocks"
      [suggestions]="suggestions()"
      [cursors]="cursors()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly destroyRef = inject(DestroyRef);
  private readonly mark = viewChild<TemplateRef<unknown>>("mark");
  private readonly insert = signal("");

  protected readonly blocks = BLOCKS;
  protected readonly agents = computed<CursorAgent[]>(() => [
    { ...AGENTS[0], avatar: this.mark() },
  ]);
  protected readonly suggestions = computed(() => [
    {
      id: "s1",
      agent: "writer",
      block: "brief",
      at: BLOCKS[1]!.text!.length,
      insert: this.insert(),
    },
  ]);
  protected readonly cursors = computed(() => ({
    writer: {
      block: "brief",
      at: this.insert().length,
      in: "s1",
      doing: "Adding detail",
      typing: this.insert().length < INSERT.length,
    },
  }));

  constructor() {
    let index = 0;
    const handle = window.setInterval(() => {
      index += 1;
      this.insert.set(INSERT.slice(0, index));
      if (index >= INSERT.length) window.clearInterval(handle);
    }, 90);
    this.destroyRef.onDestroy(() => window.clearInterval(handle));
  }
}
