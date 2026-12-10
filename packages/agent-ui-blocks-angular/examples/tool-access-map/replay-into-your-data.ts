import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  ViewChild,
  computed,
  inject,
  signal,
} from "@angular/core";
import { ToolAccessMap } from "@danzatsu/agent-ui-blocks-angular/tool-access-map";
import type {
  AccessTool,
  MapAgent,
  ToolCall,
} from "@danzatsu/agent-ui-blocks-angular/tool-access-map";

const AGENTS: MapAgent[] = [
  {
    id: "coder",
    name: "Coder",
    model: "GPT-6 Sol",
    status: "running",
    task: "Build the pricing page and wire up checkout",
    tools: [
      {
        id: "github",
        name: "GitHub",
        description: "acme/web",
        calls: [
          {
            id: "c1",
            status: "done",
            input: { branch: "pricing-page", from: "main" },
            output: { ref: "refs/heads/pricing-page" },
            at: 52_000,
            duration: 450,
          },
        ],
      },
      {
        id: "terminal",
        name: "Terminal",
        description: "Sandbox shell",
        calls: [
          {
            id: "c2",
            status: "failed",
            input: { cmd: "npm test -- checkout" },
            error: "2 of 14 tests failed – coupon codes aren't applied",
            at: 182_000,
            duration: 21_400,
          },
        ],
      },
    ],
  },
  {
    id: "research",
    name: "Researcher",
    model: "DeepSeek V4",
    status: "running",
    task: "Compare the pricing of five competitors",
    tools: [
      {
        id: "web",
        name: "Web search",
        description: "Search API",
        calls: [
          {
            id: "r1",
            status: "done",
            input: { query: "linear pricing per seat" },
            output: { results: 8, top: "linear.app/pricing" },
            at: 41_000,
            duration: 880,
          },
        ],
      },
    ],
  },
];

@Component({
  selector: "dz-example",
  imports: [ToolAccessMap],
  template: `
    <dz-tool-access-map [agents]="shown()" (onReplay)="replay($event)" />
    <ng-template #coderAvatar>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#10A37F" />
      </svg>
    </ng-template>
    <ng-template #researchAvatar>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="#D97757" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  @ViewChild("coderAvatar", { read: TemplateRef, static: true })
  private readonly coderAvatar!: TemplateRef<unknown>;
  @ViewChild("researchAvatar", { read: TemplateRef, static: true })
  private readonly researchAvatar!: TemplateRef<unknown>;

  private readonly timers: number[] = [];
  private readonly destroyRef = inject(DestroyRef);
  private readonly state = signal<MapAgent[]>(AGENTS);

  protected readonly shown = computed<MapAgent[]>(() =>
    this.state().map((entry) => ({
      ...entry,
      avatar: entry.id === "research" ? this.researchAvatar : this.coderAvatar,
    })),
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
    });
  }

  protected replay(event: {
    call: ToolCall;
    input: unknown;
    tool: AccessTool;
    agent: MapAgent;
  }): void {
    const id = `replay-${Date.now()}`;
    const at = Date.now();
    this.state.update((list) =>
      list.map((agent) =>
        agent.id !== event.agent.id
          ? agent
          : {
              ...agent,
              tools: agent.tools.map((entry) =>
                entry.id !== event.tool.id
                  ? entry
                  : {
                      ...entry,
                      calls: [
                        ...(entry.calls ?? []),
                        { id, status: "running", input: event.input, replay: true, at },
                      ],
                    },
              ),
            },
      ),
    );
    const timer = window.setTimeout(() => {
      this.state.update((list) =>
        list.map((agent) =>
          agent.id !== event.agent.id
            ? agent
            : {
                ...agent,
                tools: agent.tools.map((entry) =>
                  entry.id !== event.tool.id
                    ? entry
                    : {
                        ...entry,
                        calls: (entry.calls ?? []).map((row) =>
                          row.id === id
                            ? {
                                ...row,
                                status: "done",
                                output: { ok: true, replayed: event.call.id },
                                duration: 860,
                              }
                            : row,
                        ),
                      },
                ),
              },
        ),
      );
    }, 1600);
    this.timers.push(timer);
  }
}
