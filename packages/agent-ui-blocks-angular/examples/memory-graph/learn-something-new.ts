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
      [memories]="memories()"
      [tools]="tools"
      [using]="['figma']"
      [now]="now"
    />

    <ng-template #mark>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#7c3aed" />
      </svg>
    </ng-template>
    <ng-template #figma>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#0ACF83" />
      </svg>
    </ng-template>
    <ng-template #notion>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#111" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  @ViewChild("mark", { read: TemplateRef, static: true }) protected mark!: TemplateRef<unknown>;
  @ViewChild("figma", { read: TemplateRef, static: true }) protected figma!: TemplateRef<unknown>;
  @ViewChild("notion", { read: TemplateRef, static: true }) protected notion!: TemplateRef<unknown>;

  protected readonly memories = signal<Memory[]>(this.seed());

  protected get tools(): MemoryTool[] {
    return this.buildTools();
  }

  protected get agent() {
    return {
      id: "assistant",
      name: "Assistant",
      subtitle: "Personal assistant",
      logo: this.mark,
    };
  }

  private readonly learnedF4: Memory = {
    id: "f4",
    tag: "Preference",
    text: "Likes dark mockups",
    artifact: { name: "redesign-drafts.fig" },
    via: "figma",
    source: "Picked in the last three drafts",
    learned: NOW,
    uses: 0,
  };
  private readonly learnedP4: Memory = {
    id: "p4",
    tag: "Project",
    text: "Redesign ships Dec 11",
    artifact: { name: "standup-nov-14.md" },
    via: "notion",
    replaces: "p1",
    related: ["p5"],
    source: "Lea moved it in today's standup",
    learned: NOW,
    uses: 0,
  };

  constructor() {
    effect((onCleanup) => {
      const learnPreference = window.setTimeout(() => {
        this.memories.update((list) =>
          list.some((entry) => entry.id === "f4") ? list : [...list, this.learnedF4],
        );
      }, 1200);
      const replaceProject = window.setTimeout(() => {
        this.memories.update((list) =>
          list.some((entry) => entry.id === "f4")
            ? [...list.filter((entry) => entry.id !== "p4"), this.learnedP4]
            : list,
        );
      }, 3600);
      onCleanup(() => {
        window.clearTimeout(learnPreference);
        window.clearTimeout(replaceProject);
      });
    });
  }

  private seed(): Memory[] {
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

  private buildTools(): MemoryTool[] {
    return [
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
    ];
  }
}
