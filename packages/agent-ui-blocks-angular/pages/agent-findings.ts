import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  ViewChild,
  afterNextRender,
  computed,
  effect,
  signal,
} from "@angular/core";
import { AgentFindings } from "@danzatsu/agent-ui-blocks-angular/agent-findings";
import type { Finding, FindingAgent } from "@danzatsu/agent-ui-blocks-angular/agent-findings";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const SECOND = 1_000;
const CYCLE = 26;

interface DemoAgent {
  id: string;
  name: string;
  model: string;
  vendor: "claude" | "openai" | "gemini" | "deepseek";
  total: number;
  finish: number;
  steps: string[];
}

const AGENTS: DemoAgent[] = [
  {
    id: "auditor",
    name: "Auditor",
    model: "Claude Opus 5.5",
    vendor: "claude",
    total: 24,
    finish: 25,
    steps: [
      "Tracing calls in Vault.withdraw",
      "Checking access control on mint",
      "Reading upgrade paths",
      "Comparing roles with the spec",
    ],
  },
  {
    id: "fuzzer",
    name: "Fuzzer",
    model: "GPT-6 Sol",
    vendor: "openai",
    total: 18,
    finish: 24,
    steps: [
      "Fuzzing transfer with 10k inputs",
      "Replaying failed sequences",
      "Shrinking a failing case",
      "Fuzzing the oracle feed",
    ],
  },
  {
    id: "prover",
    name: "Prover",
    model: "Gemini 3.8 Pro",
    vendor: "gemini",
    total: 12,
    finish: 26,
    steps: [
      "Proving totalSupply invariant",
      "Checking balance conservation",
      "Bounding loop iterations",
    ],
  },
  {
    id: "gas",
    name: "Gas review",
    model: "DeepSeek V4",
    vendor: "deepseek",
    total: 10,
    finish: 17,
    steps: ["Profiling storage reads", "Packing struct slots", "Checking loop costs"],
  },
];

interface DemoFinding {
  t: number;
  id: string;
  agentId: string;
  severity: Finding["severity"];
  title: string;
  location?: string;
}

const FINDINGS: DemoFinding[] = [
  {
    t: -40,
    id: "f0",
    agentId: "gas",
    severity: "note",
    title: "Constant could be immutable",
    location: "Pool.sol:12",
  },
  {
    t: 2,
    id: "f1",
    agentId: "auditor",
    severity: "critical",
    title: "Reentrancy in withdraw()",
    location: "Vault.sol:142",
  },
  {
    t: 4.5,
    id: "f2",
    agentId: "fuzzer",
    severity: "warning",
    title: "Return value of transfer not checked",
    location: "Token.sol:88",
  },
  {
    t: 7,
    id: "f3",
    agentId: "gas",
    severity: "note",
    title: "Loop reads storage on every pass",
    location: "Pool.sol:61",
  },
  {
    t: 9.5,
    id: "f4",
    agentId: "auditor",
    severity: "warning",
    title: "Owner can mint without a cap",
    location: "Token.sol:31",
  },
  {
    t: 12,
    id: "f5",
    agentId: "prover",
    severity: "critical",
    title: "totalSupply can differ from the sum of balances",
    location: "Token.sol:204",
  },
  {
    t: 15,
    id: "f6",
    agentId: "fuzzer",
    severity: "warning",
    title: "Price used without a staleness check",
    location: "Oracle.sol:57",
  },
  {
    t: 18.5,
    id: "f7",
    agentId: "prover",
    severity: "note",
    title: "Loop bound depends on user input",
    location: "Vault.sol:96",
  },
];

@Component({
  selector: "dz-page",
  imports: [AgentFindings, ModelMark],
  template: `
    <div (pointerdown)="stopped = true" (keydown)="stopped = true">
      <dz-agent-findings
        [agents]="agents()"
        [findings]="findings()"
        title="Verification"
        [rows]="4"
        [now]="now()"
        (onOpen)="noop()"
      />
    </div>

    <ng-template #claude><dz-model-mark vendor="claude" [size]="14" /></ng-template>
    <ng-template #openai><dz-model-mark vendor="openai" [size]="14" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" [size]="14" /></ng-template>
    <ng-template #deepseek><dz-model-mark vendor="deepseek" [size]="14" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  @ViewChild("claude", { read: TemplateRef }) protected claude!: TemplateRef<unknown>;
  @ViewChild("openai", { read: TemplateRef }) protected openai!: TemplateRef<unknown>;
  @ViewChild("gemini", { read: TemplateRef }) protected gemini!: TemplateRef<unknown>;
  @ViewChild("deepseek", { read: TemplateRef }) protected deepseek!: TemplateRef<unknown>;

  protected stopped = false;
  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  private readonly initial = Date.now();
  protected readonly start = signal(this.initial);
  protected readonly clock = signal(this.initial);

  private readonly templates = signal(false);

  protected readonly agents = computed<FindingAgent[]>(() => {
    this.templates();
    const elapsed = Math.max(0, (this.now() - this.start()) / SECOND);
    if (this.bare) {
      return AGENTS.map((agent) => ({
        id: agent.id,
        name: agent.name,
        model: agent.model,
        avatar: this.avatar(agent.vendor),
        step: agent.steps[0],
        done: 0,
        total: agent.total,
      }));
    }
    return AGENTS.map((agent) => {
      const share = Math.min(1, elapsed / agent.finish);
      return {
        id: agent.id,
        name: agent.name,
        model: agent.model,
        avatar: this.avatar(agent.vendor),
        total: agent.total,
        done: Math.floor(share * agent.total),
        step: agent.steps[Math.min(agent.steps.length - 1, Math.floor(share * agent.steps.length))],
      };
    });
  });

  protected readonly findings = computed<Finding[]>(() => {
    const elapsed = Math.max(0, (this.now() - this.start()) / SECOND);
    if (this.bare) {
      return [
        {
          id: "f0",
          agentId: "gas",
          severity: "note",
          title: "Constant could be immutable",
          location: "Pool.sol:12",
          at: this.start() - 40 * SECOND,
        },
      ];
    }
    return FINDINGS.filter((item) => item.t <= elapsed).map((item) => ({
      id: item.id,
      agentId: item.agentId,
      severity: item.severity,
      title: item.title,
      location: item.location,
      at: this.start() + item.t * SECOND,
    }));
  });

  protected now(): number {
    return this.bare ? this.start() : this.clock();
  }

  protected noop(): void {
    /* the gallery page has no review tool to open */
  }

  private avatar(vendor: DemoAgent["vendor"]): TemplateRef<unknown> {
    const avatars: Record<DemoAgent["vendor"], TemplateRef<unknown>> = {
      claude: this.claude,
      openai: this.openai,
      gemini: this.gemini,
      deepseek: this.deepseek,
    };
    return avatars[vendor];
  }

  constructor() {
    afterNextRender(() => this.templates.set(true));
    effect((onCleanup) => {
      if (this.bare) return;
      const timer = window.setInterval(() => {
        if (this.stopped) return;
        const stamp = Date.now();
        if ((stamp - this.start()) / SECOND > CYCLE) {
          this.start.set(stamp);
          this.clock.set(stamp);
          return;
        }
        this.clock.set(stamp);
      }, 250);
      onCleanup(() => window.clearInterval(timer));
    });
  }
}
