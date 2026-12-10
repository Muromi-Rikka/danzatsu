import {
  ChangeDetectionStrategy,
  Component,
  effect,
  signal,
  TemplateRef,
  ViewChild,
} from "@angular/core";
import { MemoryGraph } from "@danzatsu/agent-ui-blocks-angular/memory-graph";
import type { Memory, MemoryTool } from "@danzatsu/agent-ui-blocks-angular/memory-graph";

const MINUTE = 60_000;
const NOW = Date.now();

@Component({
  selector: "dz-example",
  imports: [MemoryGraph],
  template: `
    <dz-memory-graph
      title="What Assistant knows and can reach"
      [agent]="agent"
      [memories]="memories"
      [tools]="tools"
      [using]="current().using"
      [recalling]="current().recalling"
      [now]="now"
    />

    <ng-template #mark>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#7c3aed" />
      </svg>
    </ng-template>
    <ng-template #github>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#24292f" />
      </svg>
    </ng-template>
    <ng-template #linear>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#5E6AD2" />
      </svg>
    </ng-template>
    <ng-template #notion>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#111" />
      </svg>
    </ng-template>
    <ng-template #figma>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#0ACF83" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  @ViewChild("mark", { read: TemplateRef, static: true }) protected mark!: TemplateRef<unknown>;
  @ViewChild("github", { read: TemplateRef, static: true }) protected github!: TemplateRef<unknown>;
  @ViewChild("linear", { read: TemplateRef, static: true }) protected linear!: TemplateRef<unknown>;
  @ViewChild("notion", { read: TemplateRef, static: true }) protected notion!: TemplateRef<unknown>;
  @ViewChild("figma", { read: TemplateRef, static: true }) protected figma!: TemplateRef<unknown>;

  protected readonly now = NOW;
  protected readonly beat = signal(0);
  protected readonly current = signal<{ using: string[]; recalling: string[] }>({
    using: ["github"],
    recalling: [],
  });
  private readonly beats = [
    { using: ["github"], recalling: [] as string[] },
    { using: ["linear"], recalling: ["f1"] },
    { using: ["figma"], recalling: ["p1"] },
    { using: [] as string[], recalling: ["p1", "p5"] },
  ];

  protected get agent() {
    return {
      id: "assistant",
      name: "Assistant",
      subtitle: "Personal assistant",
      logo: this.mark,
    };
  }

  protected get memories(): Memory[] {
    return [
      {
        id: "f1",
        tag: "Preference",
        text: "Prefers short answers",
        artifact: { name: "Chat · Feedback", kind: "chat" },
        source: "You asked for it twice",
        learned: NOW - 9 * MINUTE,
        uses: 63,
      },
      {
        id: "y1",
        tag: "About you",
        text: "Product designer at Lumen",
        artifact: { name: "maya-cv.pdf" },
        source: "From your profile",
        learned: NOW - 12 * MINUTE,
        uses: 41,
      },
      {
        id: "p1",
        tag: "Project",
        text: "Redesign ships Dec 4",
        artifact: { name: "kickoff-notes.docx" },
        via: "notion",
        source: "From the kickoff notes",
        learned: NOW - 6 * MINUTE,
        uses: 17,
      },
      {
        id: "p5",
        tag: "Project",
        text: "Q4 design budget €48k",
        artifact: { name: "budget-q4.xlsx" },
        related: ["p1"],
        source: "From the budget sheet",
        learned: NOW - 2 * MINUTE,
        uses: 5,
      },
    ];
  }

  protected get tools(): MemoryTool[] {
    return [
      {
        id: "github",
        name: "GitHub",
        logo: this.github,
        access: "Read & write",
        scope: "lumen/web",
        note: "Opened PR #482",
        used: NOW - 42 * MINUTE,
        calls: 318,
      },
      {
        id: "linear",
        name: "Linear",
        logo: this.linear,
        access: "Read",
        scope: "Redesign",
        note: "Listed the redesign issues",
        used: NOW - 180 * MINUTE,
        calls: 96,
      },
      {
        id: "notion",
        name: "Notion",
        logo: this.notion,
        access: "Read",
        scope: "Design wiki",
        note: "Read the standup notes",
        used: NOW - 1560 * MINUTE,
        calls: 71,
      },
      {
        id: "figma",
        name: "Figma",
        logo: this.figma,
        access: "Read",
        scope: "Lumen files",
        note: "Looked at the latest drafts",
        used: NOW - 300 * MINUTE,
        calls: 44,
      },
    ];
  }

  constructor() {
    effect((onCleanup) => {
      const timer = window.setInterval(() => {
        this.beat.update((value) => (value + 1) % this.beats.length);
        this.current.set(this.beats[this.beat()] ?? { using: [], recalling: [] });
      }, 1400);
      onCleanup(() => window.clearInterval(timer));
    });
  }
}
