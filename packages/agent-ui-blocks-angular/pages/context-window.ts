import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  effect,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { ContextWindow } from "@danzatsu/agent-ui-blocks-angular/context-window";
import type { ContextPart } from "@danzatsu/agent-ui-blocks-angular/context-window";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const PARTS: ContextPart[] = [
  { id: "system", label: "System prompt", tokens: 4200, locked: true },
  { id: "tools", label: "Tools", tokens: 12_800 },
  {
    id: "files",
    label: "Files",
    items: [
      { id: "schema", label: "schema.prisma", tokens: 9400 },
      { id: "billing", label: "billing.ts", tokens: 21_300 },
      { id: "notes", label: "meeting-notes.md", tokens: 15_400 },
    ],
  },
  { id: "chat", label: "Conversation", tokens: 108_600, compact: 0.28 },
  { id: "memory", label: "Memory", tokens: 3900 },
];

@Component({
  selector: "dz-page",
  imports: [ContextWindow, ModelMark],
  template: `
    <div (pointerdown)="stopAutoplay($event)" (keydown)="stopAutoplay($event)">
      @if (alive()) {
        <dz-context-window
          [parts]="parts"
          [limit]="limit"
          model="claude-sonnet-5-5"
          [modelIcon]="modelMark() ?? null"
          [action]="action"
        />
      }
    </div>

    <ng-template #modelIconTpl>
      <dz-model-mark vendor="claude" />
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly parts = PARTS;
  protected readonly limit = 200_000;
  protected readonly alive = signal(true);
  protected readonly action = { label: "New chat", onClick: () => this.restart() };

  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject(ElementRef).nativeElement as HTMLElement;
  private readonly modelMark = viewChild<TemplateRef<void>>("modelIconTpl");
  private readonly timers = new Set<number>();
  private stopped = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
    });

    if (this.bare) return;
    effect((onCleanup) => {
      if (!this.alive()) return;
      let step = 0;
      let pending = 0;
      const click = (selector: string) => this.host.querySelector<HTMLElement>(selector)?.click();
      const beats: Array<[number, () => void]> = [
        [3200, () => click(".ui-cwc__main[aria-expanded='false']")],
        [1300, () => click(".ui-cwc__remove")],
        [1500, () => click(".ui-cwc__compact")],
        [4200, () => click(".ui-cwc__main[aria-expanded='true']")],
        [1600, () => this.restart()],
      ];
      const next = () => {
        if (this.stopped || step >= beats.length) return;
        const [delay, act] = beats[step]!;
        pending = window.setTimeout(() => {
          if (this.stopped) return;
          act();
          step += 1;
          next();
        }, delay);
      };
      next();
      onCleanup(() => window.clearTimeout(pending));
    });
  }

  protected stopAutoplay(event: Event): void {
    if (event.isTrusted) this.stopped = true;
  }

  private restart(): void {
    this.alive.set(false);
    const timer = window.setTimeout(() => {
      this.timers.delete(timer);
      this.alive.set(true);
    }, 0);
    this.timers.add(timer);
  }
}
