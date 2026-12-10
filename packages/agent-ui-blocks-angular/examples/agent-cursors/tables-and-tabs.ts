import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  signal,
  viewChild,
} from "@angular/core";
import { acceptSuggestion, AgentCursors } from "@danzatsu/agent-ui-blocks-angular/agent-cursors";
import type {
  CursorAgent,
  CursorBlock,
  CursorSuggestion,
} from "@danzatsu/agent-ui-blocks-angular/agent-cursors";

const AGENTS = [
  { id: "planner", name: "Planner" },
  { id: "analyst", name: "Analyst" },
] as const;

const ROW = (row: number, cells: Array<string | [string, "gray" | "blue" | "amber"]>) =>
  cells.map((cell, index) =>
    typeof cell === "string"
      ? { id: `t-${row}-${index}`, text: cell }
      : { id: `t-${row}-${index}`, text: cell[0], tone: cell[1] },
  );

const DOC: CursorBlock[] = [
  { id: "t-title", kind: "title", text: "Pulse 2.0 – launch tasks" },
  {
    id: "tasks",
    kind: "table",
    addRow: true,
    rows: [
      ROW(0, ["Task", "Owner", "Due", "Status"]),
      ROW(1, ["Write the launch post", "Writer", "Nov 3", ["Doing", "blue"]]),
      ROW(2, ["Record the demo video", "Designer", "Nov 5", ["To do", "gray"]]),
      ROW(3, ["Email the waitlist", "Ops", "Nov 12", ["To do", "gray"]]),
    ],
  },
];

const TABLE: CursorBlock[] = [
  { id: "t-title", kind: "title", text: "Pulse 2.0 – launch tasks" },
  {
    id: "tasks",
    kind: "table",
    addRow: true,
    rows: [
      ROW(0, ["Task", "Owner", "Due", "Status"]),
      ROW(1, ["Write the launch post", "Writer", "Nov 3", ["Done", "blue"]]),
      ROW(2, ["Record the demo video", "Designer", "Nov 5", ["Doing", "blue"]]),
      ROW(3, ["Email the waitlist", "Ops", "Nov 12", ["To do", "gray"]]),
    ],
  },
];

const SUGGESTIONS: CursorSuggestion[] = [
  {
    id: "t1",
    agent: "analyst",
    block: "t-2-3",
    at: 0,
    remove: 5,
    insert: "Doing",
    note: "Designer started today",
  },
];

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
      [tabs]="tabs"
      [tab]="tab()"
      (onTabChange)="switchTab($event)"
      [agents]="agents()"
      [blocks]="blocks()"
      [suggestions]="suggestions()"
      [cursors]="cursors()"
      (onAccept)="accept($event)"
      (onReject)="reject($event)"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly mark = viewChild<TemplateRef<unknown>>("mark");
  protected readonly tabs = [
    { id: "doc", label: "Doc" },
    { id: "table", label: "Table" },
  ];
  protected readonly tab = signal("doc");
  protected readonly blocks = signal(DOC);
  protected readonly suggestions = signal<CursorSuggestion[]>([]);
  protected readonly agents = computed<CursorAgent[]>(() =>
    AGENTS.map((agent) => ({ ...agent, avatar: this.mark() })),
  );
  protected readonly cursors = computed(() => ({
    planner: {
      block: this.tab() === "table" ? "t-2-3" : "t-1-3",
      at: 0,
      select: 5,
      doing: "Updating the status",
    },
  }));

  protected switchTab(id: string): void {
    this.tab.set(id);
    this.blocks.set(id === "table" ? TABLE : DOC);
    this.suggestions.set(id === "table" ? SUGGESTIONS : []);
  }

  protected accept(suggestion: CursorSuggestion): void {
    const next = acceptSuggestion(this.blocks(), this.suggestions(), suggestion.id);
    this.blocks.set(next.blocks);
    this.suggestions.set(next.suggestions);
  }

  protected reject(suggestion: CursorSuggestion): void {
    this.suggestions.update((current) => current.filter((entry) => entry.id !== suggestion.id));
  }
}
