import { computed, defineComponent, h, shallowRef, watch } from "vue";
import {
  AgentMetroMap,
  type MetroLine,
  type MetroStation,
} from "@danzatsu/agent-ui-blocks-vue/agent-metro-map";
import { ModelMark } from "@danzatsu/agent-ui-blocks-vue/marks";

const stations: MetroStation[] = [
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

const lines: MetroLine[] = [
  {
    id: "planner",
    name: "Planner",
    model: "Claude Opus 5.5",
    logo: h(ModelMark, { vendor: "claude" }),
    stations: ["brief", "split", "track", "review", "staging", "signoff", "prod"],
  },
  {
    id: "coder",
    name: "Coder",
    model: "GPT-5.5 Codex",
    logo: h(ModelMark, { vendor: "openai" }),
    stations: ["split", "branch", "code", "tests", "review"],
  },
  {
    id: "writer",
    name: "Writer",
    model: "Gemini 3 Pro",
    logo: h(ModelMark, { vendor: "gemini" }),
    stations: ["split", "notes", "shots", "proof", "review"],
  },
  {
    id: "research",
    name: "Researcher",
    model: "Mistral Large 3",
    logo: h(ModelMark, { vendor: "mistral" }),
    stations: ["question", "search", "docs", "code"],
  },
  {
    id: "qa",
    name: "QA",
    model: "Kimi K3",
    logo: h(ModelMark, { vendor: "kimi" }),
    stations: ["review", "e2e", "load", "signoff"],
  },
  {
    id: "support",
    name: "Support",
    model: "Gemini 3.8 Flash",
    logo: h(ModelMark, { vendor: "gemini" }),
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

function frameLines(frame: number): MetroLine[] {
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
  return stations.map((station) =>
    Object.assign({}, station, {
      status:
        station.id === "signoff" && beat[0]?.at === "signoff" && beat[0]?.status === "running"
          ? "waiting"
          : undefined,
      duration: travelled.has(station.id) ? station.duration : undefined,
    }),
  );
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const frame = shallowRef(0);
    const fading = shallowRef(false);
    let stopped = false;
    const bare =
      typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";

    const beat = computed(() => frameLines(frame.value));
    const beatStations = computed(() => frameStations(frame.value, beat.value));

    watch(
      frame,
      (current, _previous, onCleanup) => {
        if (stopped || bare) return;
        let timer = 0;
        const later = (run: () => void, ms: number) => {
          timer = window.setTimeout(run, ms);
        };
        later(() => {
          if (stopped) return;
          if (current < FRAMES.length - 1) {
            frame.value = current + 1;
            return;
          }
          fading.value = true;
          later(() => {
            if (stopped) return;
            frame.value = 0;
            fading.value = false;
          }, 420);
        }, DELAYS[current] ?? 0);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );

    const stop = () => {
      stopped = true;
    };

    return () =>
      h(
        "div",
        {
          class: "amm-demo",
          style: { opacity: fading.value ? 0 : 1, transition: "opacity 420ms ease" },
          onPointerdownCapture: stop,
          onKeydownCapture: stop,
        },
        [
          h(AgentMetroMap, {
            title: "Ship v2.4",
            lines: beat.value,
            stations: beatStations.value,
            onApprove: () => {
              if (FRAMES[frame.value]?.[0] === "signoff") frame.value += 1;
            },
            onReject: () => {
              frame.value = 0;
            },
          }),
        ],
      );
  },
});
