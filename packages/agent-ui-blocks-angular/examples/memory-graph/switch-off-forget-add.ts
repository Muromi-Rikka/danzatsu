import { ChangeDetectionStrategy, Component, signal, TemplateRef, ViewChild } from "@angular/core";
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
      [tools]="tools()"
      [catalog]="catalog"
      [now]="now"
      (onToggle)="toggle($event)"
      (onForget)="forget($event)"
      (onAddTool)="addTool($event)"
      (onAddFiles)="addFiles($event)"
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
    <ng-template #figma>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#0ACF83" />
      </svg>
    </ng-template>
    <ng-template #slack>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#611f69" />
      </svg>
    </ng-template>
    <ng-template #gmail>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#c5221f" />
      </svg>
    </ng-template>
    <ng-template #drive>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#1a73e8" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  @ViewChild("mark", { read: TemplateRef, static: true }) protected mark!: TemplateRef<unknown>;
  @ViewChild("github", { read: TemplateRef, static: true }) protected github!: TemplateRef<unknown>;
  @ViewChild("figma", { read: TemplateRef, static: true }) protected figma!: TemplateRef<unknown>;
  @ViewChild("slack", { read: TemplateRef, static: true }) protected slack!: TemplateRef<unknown>;
  @ViewChild("gmail", { read: TemplateRef, static: true }) protected gmail!: TemplateRef<unknown>;
  @ViewChild("drive", { read: TemplateRef, static: true }) protected drive!: TemplateRef<unknown>;

  protected readonly now = NOW;
  protected readonly memories = signal<Memory[]>(this.seedMemories());
  protected readonly tools = signal<MemoryTool[]>(this.seedTools());

  protected get agent() {
    return {
      id: "assistant",
      name: "Assistant",
      subtitle: "Personal assistant",
      logo: this.mark,
    };
  }

  protected get catalog(): MemoryTool[] {
    return [
      {
        id: "slack",
        name: "Slack",
        logo: this.slack,
        access: "Read",
        scope: "#redesign",
        note: "Just connected",
      },
      {
        id: "gmail",
        name: "Gmail",
        logo: this.gmail,
        access: "Read",
        scope: "Inbox",
        note: "Just connected",
      },
      {
        id: "drive",
        name: "Google Drive",
        logo: this.drive,
        access: "Read",
        scope: "Lumen",
        note: "Just connected",
      },
    ];
  }

  protected toggle(event: { kind: "memory" | "tool"; id: string; enabled: boolean }): void {
    if (event.kind === "memory") {
      this.memories.update((list) =>
        list.map((entry) =>
          entry.id === event.id ? { ...entry, disabled: !event.enabled } : entry,
        ),
      );
      return;
    }
    this.tools.update((list) =>
      list.map((entry) => (entry.id === event.id ? { ...entry, disabled: !event.enabled } : entry)),
    );
  }

  protected forget(memory: Memory): void {
    this.memories.update((list) => list.filter((entry) => entry.id !== memory.id));
  }

  protected addTool(tool: MemoryTool): void {
    this.tools.update((list) =>
      list.some((entry) => entry.id === tool.id) ? list : [...list, tool],
    );
  }

  protected addFiles(files: File[]): void {
    this.memories.update((list) => [
      ...list,
      ...files.map((file, index) => ({
        id: `file-${Date.now()}-${index}`,
        tag: "File",
        text: file.name.replace(/\.[^.]+/, "").replace(/[-_]+/g, " "),
        artifact: { name: file.name },
        source: "You added it just now",
        learned: Date.now(),
        uses: 0,
      })),
    ]);
  }

  private seedMemories(): Memory[] {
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

  private seedTools(): MemoryTool[] {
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
}
