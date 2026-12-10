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
import { ContextWindow } from "@danzatsu/agent-ui-blocks-angular/context-window";
import type { ContextPart } from "@danzatsu/agent-ui-blocks-angular/context-window";

const BASE_PARTS: ContextPart[] = [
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
  selector: "dz-example",
  imports: [ContextWindow],
  template: `
    @for (round of rounds(); track round) {
      <dz-context-window
        [parts]="parts()"
        [limit]="200000"
        model="claude-sonnet-5-5"
        [modelIcon]="modelMark() ?? null"
        [action]="action"
        (onRemoveItem)="detach($event.partId, $event.itemId)"
        (onCompact)="compact($event)"
      />
    }

    <ng-template #modelIconTpl>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="8" fill="#D97757" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly destroyRef = inject(DestroyRef);
  private readonly modelMark = viewChild<TemplateRef<void>>("modelIconTpl");
  private readonly timers = new Set<number>();

  protected readonly parts = signal<ContextPart[]>(BASE_PARTS);
  protected readonly action = { label: "New chat", onClick: () => this.startOver() };
  private readonly round = signal(0);
  protected readonly rounds = computed(() => [this.round()]);

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
    });
  }

  protected detach(partId: string, itemId: string): void {
    this.parts.update((list) =>
      list.map((part) => {
        if (part.id !== partId || !part.items) return part;
        const item = part.items.find((entry) => entry.id === itemId);
        if (!item) return part;
        const remaining = part.items.filter((entry) => entry.id !== itemId);
        if (typeof part.tokens !== "number") return { ...part, items: remaining };
        return {
          ...part,
          items: remaining,
          tokens: Math.max(0, part.tokens - item.tokens),
        };
      }),
    );
  }

  protected compact(partId: string): void {
    const timer = window.setTimeout(() => {
      this.timers.delete(timer);
      this.parts.update((list) =>
        list.map((part) =>
          part.id === partId && typeof part.tokens === "number"
            ? { ...part, tokens: Math.round(part.tokens * (part.compact ?? 0.3)) }
            : part,
        ),
      );
    }, 1300);
    this.timers.add(timer);
  }

  protected startOver(): void {
    this.parts.set(BASE_PARTS);
    this.round.update((value) => value + 1);
  }
}
