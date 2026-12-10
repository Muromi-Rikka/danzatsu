import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  signal,
  TemplateRef,
  viewChild,
  inject,
} from "@angular/core";
import { DelegateBoard } from "@danzatsu/agent-ui-blocks-angular/delegate-board";
import type {
  DelegateAgent,
  DelegateSuggestion,
  DelegateTask,
} from "@danzatsu/agent-ui-blocks-angular/delegate-board";

const NOW = new Date(2026, 0, 1, 22, 22).getTime();

const AGENTS: Omit<DelegateAgent, "avatar">[] = [
  { id: "research", name: "Researcher", model: "Claude Opus 5.5", current: 6, rate: 0.08 },
  { id: "writer", name: "Writer", model: "DeepSeek V4", rate: 0.03 },
  { id: "coder", name: "Coder", model: "GPT-6 Sol", current: 14, rate: 0.06 },
  { id: "ops", name: "Ops", model: "Gemini 3.8 Flash", rate: 0.01 },
];

const INITIAL_TASKS: DelegateTask[] = [
  { id: "scan", title: "Competitor scan", estimate: 10, agentId: "research", tools: ["notion"] },
  { id: "auth", title: "Refactor auth", estimate: 20, agentId: "coder", tools: ["github"] },
  { id: "notes", title: "Write release notes", estimate: 12, tools: ["notion", "github"] },
  { id: "flaky", title: "Fix flaky checkout test", estimate: 20, tools: ["github"] },
  { id: "crm", title: "Clean up CRM duplicates", estimate: 18, tools: ["hubspot"] },
];

function withOwner(tasks: DelegateTask[], taskId: string, agentId: string | null): DelegateTask[] {
  const task = tasks.find((candidate) => candidate.id === taskId);
  if (!task) return tasks;
  return [
    ...tasks.filter((candidate) => candidate.id !== taskId),
    { ...task, agentId: agentId ?? undefined },
  ];
}

@Component({
  selector: "dz-example",
  imports: [DelegateBoard],
  template: `
    <dz-delegate-board
      [agents]="agents()"
      [tasks]="tasks()"
      [now]="NOW"
      [suggestion]="suggestion()"
      (onAssign)="assign($event.taskId, $event.agentId)"
    />

    <ng-template #avatarR>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7.2" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.2" text-anchor="middle" font-size="8" fill="currentColor">R</text>
      </svg>
    </ng-template>
    <ng-template #avatarW>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7.2" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.2" text-anchor="middle" font-size="8" fill="currentColor">W</text>
      </svg>
    </ng-template>
    <ng-template #avatarC>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7.2" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.2" text-anchor="middle" font-size="8" fill="currentColor">C</text>
      </svg>
    </ng-template>
    <ng-template #avatarO>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7.2" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.2" text-anchor="middle" font-size="8" fill="currentColor">O</text>
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly destroyRef = inject(DestroyRef);
  private readonly avatarR = viewChild.required<TemplateRef<unknown>>("avatarR");
  private readonly avatarW = viewChild.required<TemplateRef<unknown>>("avatarW");
  private readonly avatarC = viewChild.required<TemplateRef<unknown>>("avatarC");
  private readonly avatarO = viewChild.required<TemplateRef<unknown>>("avatarO");

  protected readonly NOW = NOW;
  private readonly tasksSignal = signal<DelegateTask[]>(INITIAL_TASKS);
  private readonly suggestionSignal = signal<DelegateSuggestion | null>(null);

  protected readonly agents = computed<DelegateAgent[]>(() => [
    { ...AGENTS[0]!, avatar: this.avatarR() },
    { ...AGENTS[1]!, avatar: this.avatarW() },
    { ...AGENTS[2]!, avatar: this.avatarC() },
    { ...AGENTS[3]!, avatar: this.avatarO() },
  ]);
  protected readonly tasks = this.tasksSignal.asReadonly();
  protected readonly suggestion = this.suggestionSignal.asReadonly();

  constructor() {
    afterNextRender(() => {
      const timer = window.setTimeout(() => {
        this.suggestionSignal.set({ taskId: "notes", agentId: "writer" });
      }, 1000);
      this.destroyRef.onDestroy(() => window.clearTimeout(timer));
    });
  }

  protected assign(taskId: string, agentId: string | null): void {
    this.tasksSignal.update((current) => withOwner(current, taskId, agentId));
    this.suggestionSignal.set(null);
  }
}
