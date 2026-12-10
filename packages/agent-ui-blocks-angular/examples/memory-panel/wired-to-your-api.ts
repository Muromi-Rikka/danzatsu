import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { MemoryPanel } from "@danzatsu/agent-ui-blocks-angular/memory-panel";
import type { Memory } from "@danzatsu/agent-ui-blocks-angular/memory-panel";

@Component({
  selector: "dz-example",
  imports: [MemoryPanel],
  template: `
    <dz-memory-panel
      [memories]="memories()"
      [enabled]="enabled()"
      [maxHeight]="420"
      (onChange)="memories.set($event)"
      (onForget)="forget($event)"
      (onRestore)="restore($event)"
      (onPause)="patch($event.id, { paused: $event.paused })"
      (onEdit)="patch($event.id, { text: $event.text })"
      (onAdd)="add($event)"
      (onEnabledChange)="enabled.set($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly memories = signal<Memory[]>(this.seed());
  protected readonly enabled = signal(true);

  protected patch(id: string, change: Partial<Memory>): void {
    this.memories.update((list) =>
      list.map((entry) => (entry.id === id ? { ...entry, ...change } : entry)),
    );
  }

  protected forget(id: string): void {
    this.memories.update((list) => list.filter((entry) => entry.id !== id));
  }

  protected restore(memory: Memory): void {
    this.memories.update((list) => [...list, memory]);
  }

  protected add(memory: Memory): void {
    this.memories.update((list) => [...list, memory]);
  }

  private seed(): Memory[] {
    return [
      {
        id: "ts",
        text: "Prefers TypeScript examples over plain JavaScript",
        category: "Preferences",
        source: "From chat",
        date: "Oct 12",
      },
      {
        id: "short",
        text: "Likes short answers first, details only when asked",
        category: "Preferences",
        source: "You added",
        date: "Oct 2",
      },
      {
        id: "inter",
        text: "Designs with Inter and a 4px spacing grid",
        category: "Preferences",
        source: "From Figma",
        date: "Oct 7",
      },
      {
        id: "role",
        text: "Product designer and front-end developer at a small studio",
        category: "Work",
        source: "From chat",
        date: "Sep 28",
      },
      {
        id: "stack",
        text: "Ships with React, Vite and Tailwind; deploys on Vercel",
        category: "Work",
        source: "From chat",
        date: "Oct 3",
      },
      {
        id: "notes",
        text: "Sends release notes to clients every Friday",
        category: "Work",
        source: "From chat",
        date: "Oct 9",
      },
      {
        id: "fintech",
        text: "Redesigning the onboarding flow for a fintech client, due Oct 24",
        category: "Projects",
        source: "From chat",
        date: "Oct 11",
      },
      {
        id: "tokens",
        text: "Keeps design tokens in one tokens.json shared with the code",
        category: "Projects",
        source: "From chat",
        date: "Oct 5",
      },
    ];
  }
}
