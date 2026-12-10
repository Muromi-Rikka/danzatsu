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

const AGENTS = [{ id: "designer", name: "Designer" }] as const;

const BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "Pulse 2.0 – launch brief" },
  {
    id: "hero",
    kind: "image",
    loading: true,
    width: 0.62,
    ratio: 1200 / 460,
    alt: "The brief on a laptop screen",
    src: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 460'%3E%3Crect width='1200' height='460' fill='%23d8d3c6'/%3E%3Crect x='120' y='90' width='960' height='280' rx='18' fill='%23eeeae1'/%3E%3Crect x='170' y='140' width='420' height='18' rx='9' fill='%23a39c8b'/%3E%3Crect x='170' y='180' width='700' height='12' rx='6' fill='%23c3bcaa'/%3E%3C/svg%3E",
  },
  {
    id: "beside",
    text: "The hero is the brief itself: one calm screen a team lead reads on Monday morning.",
  },
];

@Component({
  selector: "dz-example",
  imports: [AgentCursors],
  template: `
    <ng-template #mark>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M11 19.3Q12 21.5 12 24q0-2.5.9-4.7.9-2.2 2.6-3.8t3.8-2.6Q21.5 12 24 12q-2.5 0-4.7-.9a12.3 12.3 0 0 1-3.8-2.6 12.3 12.3 0 0 1-2.6-3.8Q12 2.5 12 0q0 2.5-1 4.7-.9 2.2-2.5 3.8a12.3 12.3 0 0 1-3.8 2.6Q2.5 12 0 12q2.5 0 4.7 1 2.2.9 3.8 2.5t2.5 3.8"
        />
      </svg>
    </ng-template>
    <dz-agent-cursors
      title="Product / Launches"
      [agents]="agents()"
      [blocks]="blocks()"
      [cursors]="cursors()"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly destroyRef = inject(DestroyRef);
  private readonly mark = viewChild<TemplateRef<unknown>>("mark");
  private readonly loading = signal(true);
  private readonly width = signal(0.62);
  private readonly resizing = signal(false);

  protected readonly agents = computed<CursorAgent[]>(() => [
    { ...AGENTS[0], avatar: this.mark() },
  ]);
  protected readonly blocks = computed<CursorBlock[]>(() =>
    BLOCKS.map((block) =>
      block.id === "hero"
        ? Object.assign({}, block, { loading: this.loading(), width: this.width() })
        : block,
    ),
  );
  protected readonly cursors = computed(() => ({
    designer: this.resizing()
      ? { block: "hero", point: "corner", select: 1, doing: "Resizing the hero" }
      : { block: "hero", doing: "Looks right" },
  }));

  constructor() {
    const loaded = window.setTimeout(() => {
      this.loading.set(false);
      this.resizing.set(true);
    }, 900);
    const placed = window.setTimeout(() => this.width.set(0.44), 1500);
    const settled = window.setTimeout(() => this.resizing.set(false), 2100);
    this.destroyRef.onDestroy(() => {
      window.clearTimeout(loaded);
      window.clearTimeout(placed);
      window.clearTimeout(settled);
    });
  }
}
