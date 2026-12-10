import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { acceptSuggestion, AgentCursors } from "@danzatsu/agent-ui-blocks-angular/agent-cursors";
import type {
  CursorAgent,
  CursorBlock,
  CursorComment,
  CursorState,
  CursorSuggestion,
} from "@danzatsu/agent-ui-blocks-angular/agent-cursors";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const DOC_AGENTS = [
  { id: "research", name: "Researcher", vendor: "claude" as const },
  { id: "designer", name: "Designer", vendor: "gemini" as const },
  { id: "coder", name: "Coder", vendor: "coder" as const },
  { id: "writer", name: "Writer", vendor: "openai" as const },
];

const TABLE_AGENTS = [
  { id: "planner", name: "Planner", vendor: "claude" as const },
  { id: "analyst", name: "Analyst", vendor: "gemini" as const },
  { id: "ops", name: "Ops", vendor: "coder" as const },
  { id: "reviewer", name: "Reviewer", vendor: "openai" as const },
];

const DOC_BLOCKS: CursorBlock[] = [
  { id: "title", kind: "title", text: "Pulse 2.0 – launch brief" },
  {
    id: "why",
    text: "Teams lose about 40% of their week to status updates. Pulse turns that work into a short daily brief, so nobody has to write one.",
  },
  {
    id: "hero",
    kind: "image",
    loading: true,
    width: 0.5,
    float: "left",
    alt: "Hero image, still rendering",
  },
  {
    id: "beside",
    text: "The hero is the brief itself: one calm screen a team lead reads on Monday morning. Short, current and written from the work, so the week starts without a status meeting.",
  },
  { id: "h-roll", kind: "heading", text: "Rollout" },
  {
    id: "code",
    kind: "code",
    text: 'const rollout = {\n  waitlist: "Nov 3",\n  everyone: "second week of November",\n};',
  },
  {
    id: "ship",
    text: "Launch week: one short post, a demo video and an email to the waitlist.",
  },
  { id: "h-what", kind: "heading", text: "What ships" },
  { id: "i1", kind: "item", text: "Daily briefs for every project, written from the work itself" },
  { id: "i2", kind: "item", text: "Nudges when a task has been quiet for too long" },
];

const ROW = (row: number, cells: Array<string | [string, "gray" | "blue" | "amber"]>) =>
  cells.map((cell, index) =>
    typeof cell === "string"
      ? { id: `t-${row}-${index}`, text: cell }
      : { id: `t-${row}-${index}`, text: cell[0], tone: cell[1] },
  );

const TABLE_BLOCKS: CursorBlock[] = [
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
      ROW(4, ["Live Q&A", "—", "Nov 14", ["Idea", "amber"]]),
    ],
  },
];

const TABS = [
  { id: "doc", label: "Doc" },
  { id: "table", label: "Table" },
];

const SOURCE_NOTE = "Q3 survey of 1,240 teams: 38%, not 40%.";

const DOC_COMMENTS: CursorComment[] = [
  {
    id: "n0",
    agent: "coder",
    block: "code",
    x: 0.025,
    y: 12,
    text: 'Should waitlist and everyone share one date format? I\'d use "Nov 3" everywhere.',
  },
];

const TABLE_SUGGESTIONS: CursorSuggestion[] = [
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

interface DocState {
  blocks: CursorBlock[];
  suggestions: CursorSuggestion[];
  comments: CursorComment[];
  cursors: Record<string, CursorState | null>;
}

const RATES: Record<string, number> = {
  research: 0.011,
  designer: 0.016,
  coder: 0.008,
  writer: 0.006,
  planner: 0.012,
  analyst: 0.009,
  ops: 0.007,
  reviewer: 0.005,
};

const position = (blocks: CursorBlock[], id: string, needle: string): number => {
  const block = blocks.find((entry) => entry.id === id);
  return (block?.text ?? "").indexOf(needle);
};

const DOC_START: DocState = {
  blocks: DOC_BLOCKS,
  suggestions: [],
  comments: DOC_COMMENTS,
  cursors: {},
};

const TABLE_START: DocState = {
  blocks: TABLE_BLOCKS,
  suggestions: [],
  comments: [],
  cursors: {},
};

type Action = [number, () => void];

@Component({
  selector: "dz-page",
  imports: [AgentCursors, ModelMark],
  template: `
    <ng-template #claude><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" /></ng-template>
    <ng-template #openai><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #coder>
      <svg viewBox="-2 -2 29 29" aria-hidden="true">
        @for (row of coderRows; track row.x) {
          <rect
            [attr.x]="row.x * 5"
            [attr.y]="row.y * 5"
            width="5"
            height="5"
            [attr.fill]="row.fill"
          />
        }
      </svg>
    </ng-template>
    <div (pointerdown)="stop()" (pointercancel)="stop()" (keydown)="stop()">
      <dz-agent-cursors
        title="Product / Launches"
        [tabs]="tabs"
        [tab]="tab()"
        (onTabChange)="switchTab($event)"
        [agents]="agents()"
        [blocks]="blocks()"
        [suggestions]="suggestions()"
        [comments]="comments()"
        [cursors]="cursors()"
        [height]="620"
        (onAccept)="accept($event)"
        (onReject)="reject($event)"
        (onAcceptAll)="acceptAll()"
        (onResolveComment)="resolve($event)"
        (onReply)="replyUp($event)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly claude = viewChild<TemplateRef<unknown>>("claude");
  private readonly gemini = viewChild<TemplateRef<unknown>>("gemini");
  private readonly openai = viewChild<TemplateRef<unknown>>("openai");
  private readonly coder = viewChild<TemplateRef<unknown>>("coder");

  protected readonly tabs = TABS;
  protected readonly tab = signal("doc");
  protected readonly doc = signal<DocState>(DOC_START);
  protected readonly costs = signal<Record<string, { cost: number }>>({});
  protected readonly round = signal(0);

  private readonly destroyRef = inject(DestroyRef);
  private stopped = false;
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";

  protected readonly blocks = computed(() => this.doc().blocks);
  protected readonly suggestions = computed(() => this.doc().suggestions);
  protected readonly comments = computed(() => this.doc().comments);
  protected readonly cursors = computed(() => this.doc().cursors);
  protected readonly coderRows = [
    { x: 0, y: 0, fill: "#FFD800" },
    { x: 0, y: 1, fill: "#FFAF00" },
    { x: 0, y: 2, fill: "#FF8205" },
    { x: 0, y: 3, fill: "#FA500F" },
    { x: 0, y: 4, fill: "#E10500" },
  ];

  protected readonly agents = computed<CursorAgent[]>(() => {
    const avatars: Record<string, TemplateRef<unknown> | undefined> = {
      claude: this.claude(),
      gemini: this.gemini(),
      openai: this.openai(),
      coder: this.coder(),
    };
    const spent = this.costs();
    const source = this.tab() === "doc" ? DOC_AGENTS : TABLE_AGENTS;
    return source.map((agent) => ({
      id: agent.id,
      name: agent.name,
      avatar: avatars[agent.vendor],
      cost: spent[agent.id]?.cost,
    }));
  });

  constructor() {
    if (this.bare) return;

    afterNextRender(() => {
      const handle = window.setInterval(() => {
        if (this.stopped) return;
        this.costs.update((current) => {
          const next = { ...current };
          for (const agent of [...DOC_AGENTS, ...TABLE_AGENTS]) {
            const state = this.doc().cursors[agent.id];
            if (!state) continue;
            const seen = next[agent.id] ?? { cost: 0.04 + Math.random() * 0.1 };
            next[agent.id] = {
              cost: seen.cost + RATES[agent.id]! * (state.typing ? 1.8 : 1),
            };
          }
          return next;
        });
      }, 500);
      this.destroyRef.onDestroy(() => window.clearInterval(handle));
    });

    effect(() => {
      const round = this.round();
      if (this.bare || this.stopped || round < 0) return;
      const handles: number[] = [];
      const actions: Action[] = [];
      const push = (ms: number, run: () => void) => actions.push([ms, run]);
      const move = (agent: string, state: CursorState | null) =>
        this.doc.update((current) => ({
          ...current,
          cursors: { ...current.cursors, [agent]: state },
        }));

      const typing = (
        start: number,
        agent: string,
        base: Omit<CursorSuggestion, "agent" | "insert">,
        insert: string,
        doing: string,
        gap: number,
      ) => {
        push(start, () =>
          this.doc.update((current) => ({
            ...current,
            suggestions: [...current.suggestions, { ...base, agent, insert: "" }],
            cursors: {
              ...current.cursors,
              [agent]: { block: base.block, at: 0, in: base.id, doing, typing: true },
            },
          })),
        );
        for (let index = 0; index < insert.length; index += 1) {
          push(start + 260 + index * gap, () =>
            this.doc.update((current) => ({
              ...current,
              suggestions: current.suggestions.some((entry) => entry.id === base.id)
                ? current.suggestions.map((entry) =>
                    entry.id === base.id ? { ...entry, insert: insert.slice(0, index + 1) } : entry,
                  )
                : current.suggestions,
              cursors: {
                ...current.cursors,
                [agent]: { block: base.block, at: index + 1, in: base.id, doing, typing: true },
              },
            })),
          );
        }
      };

      const writing = (
        start: number,
        agent: string,
        id: string,
        spot: { block: string; x?: number; y?: number },
        text: string,
        doing: string,
        gap: number,
      ) => {
        push(start, () =>
          this.doc.update((current) => ({
            ...current,
            comments: [...current.comments, { id, agent, ...spot, text: "", open: true }],
            cursors: { ...current.cursors, [agent]: { block: id, at: 0, doing, typing: true } },
          })),
        );
        for (let index = 0; index < text.length; index += 1) {
          push(start + 360 + index * gap, () =>
            this.doc.update((current) => ({
              ...current,
              comments: current.comments.map((entry) =>
                entry.id === id ? { ...entry, text: text.slice(0, index + 1) } : entry,
              ),
              cursors: {
                ...current.cursors,
                [agent]: { block: id, at: index + 1, doing, typing: true },
              },
            })),
          );
        }
      };

      push(400, () =>
        move("research", {
          block: "why",
          at: position(DOC_BLOCKS, "why", "about 40%"),
          doing: "Checking the numbers",
        }),
      );
      push(650, () => move("designer", { block: "hero", doing: "Waiting for the render" }));
      push(900, () =>
        move("coder", {
          block: "code",
          at: position(DOC_BLOCKS, "code", SOURCE_NOTE),
          doing: "Reading the config",
        }),
      );
      push(1150, () =>
        move("writer", {
          block: "title",
          at: position(DOC_BLOCKS, "title", "brief"),
          doing: "Reading the brief",
        }),
      );
      push(1600, () =>
        move("research", {
          block: "why",
          at: position(DOC_BLOCKS, "why", "about 40%"),
          select: 9,
          doing: "Checking the numbers",
        }),
      );
      push(2000, () =>
        move("coder", {
          block: "code",
          at: position(DOC_BLOCKS, "code", SOURCE_NOTE),
          select: 23,
          doing: "Fixing the date",
        }),
      );
      push(2700, () =>
        move("designer", { block: "hero", point: "corner", doing: "Resizing the hero" }),
      );
      push(3200, () =>
        move("designer", { block: "hero", point: "corner", select: 1, doing: "Resizing the hero" }),
      );
      push(3550, () =>
        this.doc.update((current) => ({
          ...current,
          blocks: current.blocks.map((block) =>
            block.id === "hero" ? { ...block, width: 0.36 } : block,
          ),
        })),
      );
      push(4300, () => move("designer", { block: "hero", doing: "Looks right" }));

      typing(
        2600,
        "research",
        {
          id: "r1",
          block: "why",
          at: position(DOC_BLOCKS, "why", "about 40%"),
          remove: 9,
          note: "Q3 survey of 1,240 teams",
        },
        "38%",
        "Fixing the number",
        170,
      );
      typing(
        3300,
        "coder",
        {
          id: "c1",
          block: "code",
          at: position(DOC_BLOCKS, "code", SOURCE_NOTE),
          remove: 23,
          note: "Matches the launch calendar",
        },
        "Nov 10",
        "Fixing the date",
        120,
      );
      push(2400, () =>
        move("writer", {
          block: "title",
          at: position(DOC_BLOCKS, "title", "brief"),
          select: 5,
          doing: "Finding a sharper title",
        }),
      );
      typing(
        4200,
        "writer",
        {
          id: "w1",
          block: "title",
          at: position(DOC_BLOCKS, "title", "brief"),
          remove: 5,
          note: "It's a plan with dates now, not a brief",
        },
        "plan",
        "Renaming",
        120,
      );

      writing(
        5400,
        "research",
        "n1",
        { block: "why", x: 0.025, y: 12 },
        SOURCE_NOTE,
        "Adding the source",
        36,
      );
      push(8064, () =>
        this.doc.update((current) => ({
          ...current,
          comments: current.comments.map((entry) =>
            entry.id === "n1" ? { ...entry, open: false } : entry,
          ),
        })),
      );
      push(5600, () => move("designer", null));
      push(6300, () =>
        move("coder", {
          block: "code",
          at: position(DOC_BLOCKS, "code", "waitlist"),
          doing: "Checking the rest",
        }),
      );
      push(8300, () =>
        move("research", {
          block: "why",
          at: position(DOC_BLOCKS, "why", "daily brief"),
          doing: "Done",
        }),
      );
      push(8600, () => move("coder", null));
      push(9600, () => move("research", null));
      push(5150, () => move("writer", null));

      push(7600, () =>
        this.doc.update((current) => {
          if (!current.suggestions.some((entry) => entry.id === "r1")) return current;
          const next = acceptSuggestion(current.blocks, current.suggestions, "r1");
          return { ...current, blocks: next.blocks, suggestions: next.suggestions };
        }),
      );
      push(12800, () => this.doc.update((current) => ({ ...current, cursors: {} })));
      push(14400, () => {
        this.doc.set(DOC_START);
        this.costs.set({});
        this.round.update((value) => value + 1);
      });

      for (const [ms, run] of actions) {
        handles.push(
          window.setTimeout(() => {
            if (!this.stopped) run();
          }, ms),
        );
      }
      return () => {
        for (const handle of handles) window.clearTimeout(handle);
      };
    });
  }

  protected stop(): void {
    this.stopped = true;
  }

  protected switchTab(id: string): void {
    this.stopped = true;
    this.tab.set(id);
    this.doc.set(id === "doc" ? DOC_START : TABLE_START);
    this.costs.set({});
  }

  protected accept(suggestion: CursorSuggestion): void {
    this.doc.update((current) => {
      const next = acceptSuggestion(current.blocks, current.suggestions, suggestion.id);
      return { ...current, blocks: next.blocks, suggestions: next.suggestions };
    });
  }

  protected reject(suggestion: CursorSuggestion): void {
    this.doc.update((current) => ({
      ...current,
      suggestions: current.suggestions.filter((entry) => entry.id !== suggestion.id),
    }));
  }

  protected acceptAll(): void {
    this.doc.update((current) =>
      current.suggestions.reduce((state, suggestion) => {
        const next = acceptSuggestion(state.blocks, state.suggestions, suggestion.id);
        return Object.assign({}, state, { blocks: next.blocks, suggestions: next.suggestions });
      }, current),
    );
  }

  protected resolve(comment: CursorComment): void {
    this.doc.update((current) => ({
      ...current,
      comments: current.comments.filter((entry) => entry.id !== comment.id),
    }));
  }

  protected replyUp(event: { comment: CursorComment; text: string }): void {
    this.doc.update((current) => ({
      ...current,
      comments: current.comments.map((entry) =>
        entry.id === event.comment.id ? { ...entry, text: event.text, open: false } : entry,
      ),
    }));
  }
}
