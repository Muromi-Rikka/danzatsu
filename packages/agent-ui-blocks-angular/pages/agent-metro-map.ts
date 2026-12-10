import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  signal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { AgentMetroMap } from "@danzatsu/agent-ui-blocks-angular/agent-metro-map";
import type { MetroLine, MetroStation } from "@danzatsu/agent-ui-blocks-angular/agent-metro-map";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

type BaseLine = Omit<MetroLine, "logo">;

const STATIONS: MetroStation[] = [
  {
    id: "question",
    label: "Question",
    col: 0,
    row: 0,
    labelSide: "above",
    detail: "Why do invoice totals sometimes differ by a cent?",
    tools: [{ name: "Linear – BIL-482" }],
    duration: 2_000,
  },
  {
    id: "search",
    label: "Search",
    col: 1,
    row: 0,
    labelSide: "above",
    tools: [{ name: "GitHub – search_code" }, { name: "Slack – #billing" }],
    duration: 18_000,
  },
  {
    id: "docs",
    label: "Read docs",
    col: 2,
    row: 0,
    labelSide: "above",
    tools: [{ name: "Notion – billing rules" }],
    duration: 34_000,
  },
  {
    id: "brief",
    label: "Brief",
    col: 0,
    row: 2,
    detail: "Ship v2.4 – the invoice rounding fix and its changelog.",
    tools: [{ name: "Linear – BIL-482" }],
    duration: 4_000,
  },
  {
    id: "split",
    label: "Split work",
    col: 1,
    row: 2,
    detail: "Planner hands the fix to Coder and the notes to Writer.",
    tools: [{ name: "Linear – two sub-issues" }],
    duration: 12_000,
  },
  {
    id: "branch",
    label: "Branch",
    col: 2,
    row: 1,
    labelSide: "above",
    tools: [{ name: "GitHub – fix/invoice-rounding" }],
    duration: 2_000,
  },
  {
    id: "code",
    label: "Write fix",
    col: 3,
    row: 1,
    labelSide: "above",
    detail: "Researcher's findings come in here – rounds once per invoice instead of per line.",
    tools: [{ name: "GitHub – 3 files" }],
    duration: 160_000,
  },
  {
    id: "tests",
    label: "Tests",
    col: 4,
    row: 1,
    labelSide: "above",
    tools: [{ name: "GitHub Actions – 214 passed" }],
    duration: 72_000,
  },
  {
    id: "track",
    label: "Track",
    col: 3,
    row: 2,
    detail: "Planner watches every line and keeps Linear up to date.",
    tools: [{ name: "Linear" }, { name: "Slack – #release" }],
    duration: 370_000,
  },
  {
    id: "notes",
    label: "Draft notes",
    col: 2,
    row: 3,
    tools: [{ name: "Notion – changelog draft" }],
    duration: 38_000,
  },
  {
    id: "shots",
    label: "Screenshots",
    col: 3,
    row: 3,
    tools: [{ name: "Notion – 2 images" }],
    duration: 21_000,
  },
  {
    id: "proof",
    label: "Proofread",
    col: 4,
    row: 3,
    detail: "Writer hands the help article over to Support here.",
    duration: 9_000,
  },
  {
    id: "review",
    label: "Review",
    col: 5,
    row: 2,
    detail: "Code and notes come together – one pull request, one changelog entry.",
    tools: [{ name: "GitHub – PR #482" }, { name: "Notion" }],
    duration: 65_000,
  },
  {
    id: "e2e",
    label: "E2E tests",
    col: 7,
    row: 3,
    tools: [{ name: "GitHub Actions – checkout flow" }],
    duration: 138_000,
  },
  {
    id: "load",
    label: "Load test",
    col: 8,
    row: 3,
    tools: [{ name: "Vercel – preview" }],
    duration: 100_000,
  },
  {
    id: "staging",
    label: "Staging",
    col: 6,
    row: 2,
    tools: [{ name: "Vercel – preview" }],
    duration: 48_000,
  },
  {
    id: "signoff",
    label: "Sign-off",
    col: 8,
    row: 2,
    detail: "QA's results and your OK before it goes to production.",
    tools: [{ name: "Slack – asks you in a DM" }],
    duration: 6_000,
  },
  {
    id: "help",
    label: "Help article",
    col: 5,
    row: 4,
    tools: [{ name: "Notion – help center" }],
    duration: 90_000,
  },
  {
    id: "translate",
    label: "Translate",
    col: 6,
    row: 4,
    tools: [{ name: "Notion – DE, FR, JA" }],
    duration: 52_000,
  },
  {
    id: "publish",
    label: "Publish docs",
    col: 7,
    row: 4,
    tools: [{ name: "Notion – published" }],
    duration: 6_000,
  },
  {
    id: "prod",
    label: "Production",
    col: 9,
    row: 1,
    labelSide: "above",
    tools: [{ name: "Vercel – production" }],
    duration: 62_000,
  },
];

const LINES: BaseLine[] = [
  {
    id: "planner",
    name: "Planner",
    model: "Claude Opus 5.5",
    stations: ["brief", "split", "track", "review", "staging", "signoff", "prod"],
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-5.5 Codex",
    stations: ["split", "branch", "code", "tests", "review"],
  },
  {
    id: "writer",
    name: "Writer",
    model: "Gemini 3 Pro",
    stations: ["split", "notes", "shots", "proof", "review"],
  },
  {
    id: "research",
    name: "Researcher",
    model: "Mistral Large 3",
    stations: ["question", "search", "docs", "code"],
  },
  {
    id: "qa",
    name: "QA",
    model: "Kimi K3",
    stations: ["review", "e2e", "load", "signoff"],
  },
  {
    id: "support",
    name: "Support",
    model: "Gemini 3.8 Flash",
    stations: ["proof", "help", "translate", "publish"],
  },
];

// One row per beat: each cell is a line's station, `!` marks done, empty means idle.
const FRAMES = [
  ["brief", "", "", "question", "", ""],
  ["split", "", "", "search", "", ""],
  ["track", "branch", "notes", "docs", "", ""],
  ["track", "code", "shots", "code!", "", ""],
  ["track", "tests", "proof", "code!", "", ""],
  ["track", "review!", "proof", "code!", "", "help"],
  ["track", "review!", "review!", "code!", "", "translate"],
  ["review", "review!", "review!", "code!", "e2e", "publish!"],
  ["staging", "review!", "review!", "code!", "load", "publish!"],
  ["signoff", "review!", "review!", "code!", "signoff!", "publish!"],
  ["prod!", "review!", "review!", "code!", "signoff!", "publish!"],
];

const DELAYS = [1800, 1700, 2000, 1800, 1800, 1800, 1800, 1900, 1900, 4200, 4200];

function barePage(): boolean {
  return new URLSearchParams(location.search).get("bare") === "1";
}

function frameLines(frame: number, lines: MetroLine[]): MetroLine[] {
  return lines.map((line, index) => {
    const cell = FRAMES[frame]?.[index] ?? "";
    const at = cell.replace("!", "") || line.stations[0];
    const status: MetroLine["status"] =
      cell === "" ? "idle" : cell.endsWith("!") ? "done" : "running";
    return Object.assign({}, line, { at, status });
  });
}

function frameStations(frame: number, beat: MetroLine[]): MetroStation[] {
  const travelled = new Set<string>();
  for (const line of beat) {
    const status = line.status ?? "idle";
    if (status === "idle") continue;
    const at = line.at ?? line.stations[0];
    if (!at) continue;
    const stop = status === "done" ? line.stations.length : line.stations.indexOf(at);
    if (stop < 0) continue;
    for (const id of line.stations.slice(0, stop)) travelled.add(id);
  }
  return STATIONS.map((station) =>
    Object.assign({}, station, {
      status:
        station.id === "signoff" && beat[0]?.at === "signoff" && beat[0]?.status === "running"
          ? ("waiting" as const)
          : undefined,
      duration: travelled.has(station.id) ? station.duration : undefined,
    }),
  );
}

@Component({
  selector: "dz-page",
  imports: [AgentMetroMap, ModelMark, NgTemplateOutlet],
  template: `
    <div
      class="amm-demo"
      [attr.style]="
        fading()
          ? 'opacity: 0; transition: opacity 420ms ease;'
          : 'opacity: 1; transition: opacity 420ms ease;'
      "
      (pointerdown)="stop()"
      (keydown)="stop()"
    >
      <dz-agent-metro-map
        title="Ship v2.4"
        [lines]="beat()"
        [stations]="beatStations()"
        (onApprove)="approve()"
        (onReject)="reject()"
      />
    </div>

    <ng-template #claudeMark><dz-model-mark vendor="claude" /></ng-template>
    <ng-template #openaiMark><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #geminiMark><dz-model-mark vendor="gemini" /></ng-template>
    <ng-template #mistralMark><dz-model-mark vendor="mistral" /></ng-template>
    <ng-template #kimiMark><dz-model-mark vendor="kimi" /></ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly claudeMark = viewChild.required<TemplateRef<unknown>>("claudeMark");
  private readonly openaiMark = viewChild.required<TemplateRef<unknown>>("openaiMark");
  private readonly geminiMark = viewChild.required<TemplateRef<unknown>>("geminiMark");
  private readonly mistralMark = viewChild.required<TemplateRef<unknown>>("mistralMark");
  private readonly kimiMark = viewChild.required<TemplateRef<unknown>>("kimiMark");

  private readonly bare = barePage();
  private readonly frame = signal(0);
  protected readonly fading = signal(false);
  private stopped = false;

  private readonly lines = computed<MetroLine[]>(() =>
    LINES.map((line) => ({ ...line, logo: this.logoFor(line.id) })),
  );

  protected readonly beat = computed(() => frameLines(this.frame(), this.lines()));
  protected readonly beatStations = computed(() => frameStations(this.frame(), this.beat()));

  constructor() {
    effect((onCleanup) => {
      const current = this.frame();
      if (this.stopped || this.bare) return;
      let timer = 0;
      const later = (run: () => void, ms: number) => {
        timer = window.setTimeout(run, ms);
      };
      later(() => {
        if (this.stopped) return;
        if (current < FRAMES.length - 1) {
          this.frame.set(current + 1);
          return;
        }
        this.fading.set(true);
        later(() => {
          if (this.stopped) return;
          this.frame.set(0);
          this.fading.set(false);
        }, 420);
      }, DELAYS[current] ?? 0);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected stop(): void {
    this.stopped = true;
  }

  protected approve(): void {
    this.frame.update((value) => (FRAMES[value]?.[0] === "signoff" ? value + 1 : value));
  }

  protected reject(): void {
    this.frame.set(0);
  }

  private logoFor(id: string): TemplateRef<unknown> | null {
    if (id === "planner") return this.claudeMark();
    if (id === "coder") return this.openaiMark();
    if (id === "writer" || id === "support") return this.geminiMark();
    if (id === "research") return this.mistralMark();
    if (id === "qa") return this.kimiMark();
    return null;
  }
}
