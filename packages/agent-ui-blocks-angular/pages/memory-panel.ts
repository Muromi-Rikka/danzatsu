import { ChangeDetectionStrategy, Component, effect, ElementRef, viewChild } from "@angular/core";
import { MemoryPanel } from "@danzatsu/agent-ui-blocks-angular/memory-panel";
import type { Memory } from "@danzatsu/agent-ui-blocks-angular/memory-panel";

const MEMORIES: Memory[] = [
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

@Component({
  selector: "dz-page",
  imports: [MemoryPanel],
  template: `
    <div #host (pointerdown)="stop()" (keydown)="stop()">
      <dz-memory-panel [memories]="memories" [maxHeight]="330" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly memories = MEMORIES;
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private readonly host = viewChild<ElementRef<HTMLDivElement>>("host");
  private stopped = false;

  private readonly beats: Array<[number, string]> = [
    [700, '[data-memory="short"] [data-act="pause"]'],
    [2700, '[data-memory="ts"] [data-act="forget"]'],
    [2600, ".ui-mpc__action--undo"],
    [2200, ".ui-mpc__chip:nth-child(4)"],
    [2400, ".ui-mpc__chip:nth-child(1)"],
    [1800, '[data-memory="short"] [data-act="pause"]'],
  ];

  constructor() {
    effect((onCleanup) => {
      if (this.bare) return;
      let pending = 0;
      let index = 0;
      let first = 700;
      const step = () => {
        if (this.stopped) return;
        if (index >= this.beats.length) {
          index = 0;
          first = 1800;
        }
        const beat = this.beats[index]!;
        const delay = index === 0 ? first : beat[0];
        pending = window.setTimeout(() => {
          if (this.stopped) return;
          const row = this.host()?.nativeElement;
          row?.querySelector<HTMLElement>(beat[1])?.click();
          index += 1;
          step();
        }, delay);
      };
      step();
      onCleanup(() => window.clearTimeout(pending));
    });
  }

  protected stop(): void {
    this.stopped = true;
  }
}
