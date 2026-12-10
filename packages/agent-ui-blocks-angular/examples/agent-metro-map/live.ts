import { ChangeDetectionStrategy, Component, computed, effect, signal } from "@angular/core";
import { AgentMetroMap } from "@danzatsu/agent-ui-blocks-angular/agent-metro-map";
import type {
  MetroLine,
  MetroLineStatus,
  MetroStation,
} from "@danzatsu/agent-ui-blocks-angular/agent-metro-map";

const STATIONS: MetroStation[] = [
  { id: "brief", label: "Brief", col: 0, row: 1 },
  { id: "split", label: "Split work", col: 1, row: 1 },
  { id: "track", label: "Track", col: 2, row: 1 },
  { id: "review", label: "Review", col: 3, row: 1 },
  { id: "prod", label: "Production", col: 4, row: 1 },
  { id: "branch", label: "Branch", col: 1, row: 2 },
  { id: "code", label: "Write fix", col: 2, row: 2 },
  { id: "tests", label: "Tests", col: 3, row: 2 },
  { id: "question", label: "Question", col: 0, row: 0, labelSide: "above" },
  { id: "search", label: "Search", col: 1, row: 0, labelSide: "above" },
  { id: "docs", label: "Read docs", col: 2, row: 0, labelSide: "above" },
];

const LINES: MetroLine[] = [
  {
    id: "planner",
    name: "Planner",
    model: "Claude Opus 5.5",
    stations: ["brief", "split", "track", "review", "prod"],
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-5.5 Codex",
    stations: ["split", "branch", "code", "tests", "review"],
  },
  {
    id: "research",
    name: "Researcher",
    model: "Claude Sonnet 5.5",
    stations: ["question", "search", "docs", "code"],
  },
];

const BEATS: Array<Array<[string, MetroLineStatus]>> = [
  [
    ["brief", "running"],
    ["split", "running"],
    ["question", "running"],
  ],
  [
    ["split", "running"],
    ["code", "running"],
    ["docs", "running"],
  ],
  [
    ["track", "running"],
    ["tests", "done"],
    ["code", "done"],
  ],
  [
    ["review", "done"],
    ["review", "done"],
    ["code", "done"],
  ],
  [
    ["prod", "done"],
    ["review", "done"],
    ["code", "done"],
  ],
];

@Component({
  selector: "dz-example",
  imports: [AgentMetroMap],
  template: ` <dz-agent-metro-map title="Ship v2.4" [lines]="lines()" [stations]="stations" /> `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly stations = STATIONS;
  protected readonly frame = signal(0);

  protected readonly lines = computed<MetroLine[]>(() =>
    LINES.map((line, index) => {
      const beat = BEATS[this.frame()]?.[index];
      return { ...line, at: beat?.[0] ?? line.stations[0], status: beat?.[1] ?? "idle" };
    }),
  );

  constructor() {
    effect((onCleanup) => {
      const frame = this.frame();
      const timer = window.setTimeout(
        () => this.frame.set(frame === BEATS.length - 1 ? 0 : frame + 1),
        1800,
      );
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}
