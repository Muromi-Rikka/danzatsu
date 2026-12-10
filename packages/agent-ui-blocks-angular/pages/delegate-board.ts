import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import type { OnDestroy, OnInit } from "@angular/core";
import { DelegateBoard } from "@danzatsu/agent-ui-blocks-angular/delegate-board";
import type {
  DelegateAgent,
  DelegateMode,
  DelegateSuggestion,
  DelegateTask,
} from "@danzatsu/agent-ui-blocks-angular/delegate-board";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const NOW = new Date(2026, 0, 1, 22, 22).getTime();

const INITIAL_TASKS: DelegateTask[] = [
  { id: "scan", title: "Competitor scan", estimate: 10, agentId: "research", tools: ["notion"] },
  { id: "auth", title: "Refactor auth", estimate: 20, agentId: "coder", tools: ["github"] },
  {
    id: "sdk",
    title: "Upgrade Stripe SDK",
    estimate: 8,
    agentId: "coder",
    tools: ["stripe", "github"],
  },
  { id: "notes", title: "Write release notes", estimate: 12, tools: ["notion", "github"] },
  { id: "flaky", title: "Fix flaky checkout test", estimate: 20, tools: ["github"] },
  { id: "churn", title: "Summarize churn calls", estimate: 15, tools: ["slack", "notion"] },
  { id: "pricing", title: "Update pricing page", estimate: 10, tools: ["figma"] },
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
  selector: "dz-page",
  imports: [DelegateBoard, ModelMark],
  template: `
    <div (pointerdown)="stop($event.isTrusted)" (keydown)="stop($event.isTrusted)">
      <dz-delegate-board
        [agents]="agents()"
        [tasks]="tasks()"
        [mode]="mode()"
        [suggestion]="suggestion()"
        [now]="NOW"
        (onModeChange)="mode.set($event)"
        (onAssign)="assign($event.taskId, $event.agentId)"
      />
    </div>

    <ng-template #claudeMark><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #deepseekMark><dz-model-mark vendor="deepseek" /></ng-template>
    <ng-template #openaiMark><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #geminiMark><dz-model-mark vendor="gemini" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page implements OnInit, OnDestroy {
  private readonly claudeMark = viewChild.required<TemplateRef<unknown>>("claudeMark");
  private readonly deepseekMark = viewChild.required<TemplateRef<unknown>>("deepseekMark");
  private readonly openaiMark = viewChild.required<TemplateRef<unknown>>("openaiMark");
  private readonly geminiMark = viewChild.required<TemplateRef<unknown>>("geminiMark");

  protected readonly NOW = NOW;
  protected readonly mode = signal<DelegateMode>("manual");
  protected readonly tasks = signal<DelegateTask[]>(INITIAL_TASKS);
  protected readonly suggestion = signal<DelegateSuggestion | null>(null);

  protected readonly agents = computed<DelegateAgent[]>(() => [
    {
      id: "research",
      name: "Researcher",
      model: "Claude Opus 5.5",
      current: 6,
      rate: 0.08,
      avatar: this.claudeMark(),
    },
    {
      id: "writer",
      name: "Writer",
      model: "DeepSeek V4",
      rate: 0.03,
      avatar: this.deepseekMark(),
    },
    {
      id: "coder",
      name: "Coder",
      model: "GPT-6 Sol",
      current: 14,
      rate: 0.06,
      avatar: this.openaiMark(),
    },
    {
      id: "ops",
      name: "Ops",
      model: "Gemini 3.8 Flash",
      rate: 0.01,
      avatar: this.geminiMark(),
    },
  ]);

  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  private stopped = false;
  private timers: number[] = [];

  ngOnInit(): void {
    this.restart();
  }

  ngOnDestroy(): void {
    this.clear();
  }

  protected assign(taskId: string, agentId: string | null): void {
    this.tasks.update((previous) => withOwner(previous, taskId, agentId));
  }

  protected stop(trusted: boolean): void {
    if (!trusted || this.stopped) return;
    this.stopped = true;
    this.clear();
    this.suggestion.set(null);
  }

  private clear(): void {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers = [];
  }

  private restart(): void {
    this.clear();
    this.tasks.set(INITIAL_TASKS);
    this.suggestion.set(null);
    this.mode.set("manual");
    if (this.bare || this.stopped) return;
    const after = (run: () => void, delay: number) => {
      this.timers.push(window.setTimeout(run, delay));
    };
    const propose = (taskId: string, agentId: string, delay: number) => {
      after(() => this.suggestion.set({ taskId, agentId }), delay);
      after(() => {
        this.suggestion.set(null);
        this.tasks.update((previous) => withOwner(previous, taskId, agentId));
      }, delay + 1100);
    };
    propose("notes", "writer", 1200);
    propose("flaky", "coder", 3200);
    propose("sdk", "ops", 5200);
    after(() => this.mode.set("auto"), 7200);
    after(() => this.restart(), 13500);
  }
}
