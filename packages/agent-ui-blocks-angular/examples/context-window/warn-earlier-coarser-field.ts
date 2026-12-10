import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from "@angular/core";
import { ContextWindow } from "@danzatsu/agent-ui-blocks-angular/context-window";
import type { ContextPart } from "@danzatsu/agent-ui-blocks-angular/context-window";

const LIMIT = 1_000_000;

@Component({
  selector: "dz-example",
  imports: [ContextWindow],
  template: `
    <dz-context-window
      [parts]="parts()"
      [limit]="limit"
      [warnAt]="0.6"
      [cells]="120"
      [columns]="24"
      title="Context"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly limit = LIMIT;
  private readonly chat = signal(500_000);

  protected readonly parts = computed<ContextPart[]>(() => [
    { id: "system", label: "System prompt", tokens: 4200, locked: true },
    { id: "tools", label: "Tools", tokens: 12_800 },
    { id: "files", label: "Files", tokens: 86_000 },
    { id: "chat", label: "Conversation", tokens: this.chat() },
    { id: "memory", label: "Memory", tokens: 3900 },
  ]);

  constructor() {
    const timer = window.setInterval(() => {
      this.chat.update((value) => (value >= 780_000 ? 480_000 : value + 12_000));
    }, 1000);
    inject(DestroyRef).onDestroy(() => window.clearInterval(timer));
  }
}
