import {
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type VNode,
} from "vue";
import {
  VoiceSession,
  type VoiceLatencyPart,
  type VoiceSettingsSection,
  type VoiceStatus,
  type VoiceTurn,
} from "@danzatsu/agent-ui-blocks-vue/voice-session";

const iconProps = {
  fill: "none",
  stroke: "currentColor",
  "stroke-width": "1.6",
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
  viewBox: "0 0 24 24",
} as const;

const ICONS = {
  transcript: ["M4 6h16", "M4 12h11", "M4 18h7"],
  noise: ["M3 12h2", "M7 8v8", "M11 5v14", "M15 9v6", "M19 11v2", "M21 12h0"],
  record: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"],
  budget: ["M3.5 15a8.5 8.5 0 1 1 17 0", "M12 15l3.5-4.5", "M12 16a1 1 0 1 0 0-2 1 1 0 0 0 0 2z"],
  copy: [
    "M9 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z",
    "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
  ],
  download: ["M12 3v12", "M7 10l5 5 5-5", "M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"],
};

function Icon(paths: string[]) {
  return h("svg", { ...iconProps, "aria-hidden": "true" }, [
    ...paths.map((path) => h("path", { d: path, key: path })),
  ]);
}

const PART_PATHS = {
  Endpoint: ["M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z", "M9.5 9.5h5v5h-5z"],
  Transcribe: ICONS.transcript,
  Model: [
    "M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z",
    "M9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3",
  ],
  Voice: ["M4 9.5v5h3.5l4.5 4v-13l-4.5 4z", "M15.5 9a4 4 0 0 1 0 6", "M18 6.5a7.5 7.5 0 0 1 0 11"],
  Network: [
    "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z",
    "M3 12h18",
    "M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3z",
  ],
};

const parts = (
  endpoint: number,
  transcribe: number,
  model: number,
  voice: number,
  network: number,
): VoiceLatencyPart[] => [
  {
    id: `e-${endpoint}`,
    label: "Endpoint",
    ms: endpoint,
    icon: Icon(PART_PATHS.Endpoint),
  },
  {
    id: `t-${transcribe}`,
    label: "Transcribe",
    ms: transcribe,
    icon: Icon(PART_PATHS.Transcribe),
  },
  { id: `m-${model}`, label: "Model", ms: model, icon: Icon(PART_PATHS.Model) },
  { id: `v-${voice}`, label: "Voice", ms: voice, icon: Icon(PART_PATHS.Voice) },
  { id: `n-${network}`, label: "Network", ms: network, icon: Icon(PART_PATHS.Network) },
];

interface Exchange {
  person: string;
  agent: string;
  latency: VoiceLatencyPart[];
  cutAt?: number;
}

const AVATAR =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop stop-color='%23d9d2c7'/%3E%3Cstop offset='1' stop-color='%23b9afa1'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='40' height='40' fill='url(%23g)'/%3E%3Ccircle cx='20' cy='15' r='7' fill='%236a6258'/%3E%3Cpath d='M6 40c0-8 6-13 14-13s14 5 14 13z' fill='%236a6258'/%3E%3C/svg%3E";

function seedExchanges(): Exchange[] {
  return [
    {
      person: "Hi, I have a question about my bill.",
      agent: "Of course, Maya. What would you like to know?",
      latency: parts(170, 65, 230, 120, 45),
    },
    {
      person: "It shows a charge I don't recognise.",
      agent: "Let me look that up for you.",
      latency: parts(180, 70, 190, 110, 40),
    },
    {
      person: "It's from March, around the fifth.",
      agent: "I found it – that is your annual plan renewal.",
      latency: parts(190, 75, 300, 115, 50),
    },
    {
      person: "But I switched to monthly in February.",
      agent: "You're right, the switch went through on February 12.",
      latency: parts(200, 80, 470, 140, 55),
    },
    {
      person: "So why was I charged for the year?",
      agent: "The renewal ran before the switch was applied. I'll fix that.",
      latency: parts(175, 70, 220, 115, 45),
    },
  ];
}

function script(): Exchange[] {
  return [
    {
      person: "Thanks. I think April was charged twice too.",
      agent:
        "I can see both April charges. The second one is a duplicate, so I'll refund it right away.",
      latency: parts(180, 70, 210, 120, 45),
    },
    {
      person: "Great. How long does the refund take?",
      agent:
        "Refunds usually land in three to five business days, depending on your bank. You'll also get an email as soon as it is on its way, and if nothing shows up by Friday just reply to it.",
      latency: parts(190, 80, 560, 170, 60),
      cutAt: 0.5,
    },
    {
      person: "Sorry, could you send that email to my work address instead?",
      agent: "Of course. I've switched it to your work address and sent the confirmation there.",
      latency: parts(170, 60, 230, 110, 40),
    },
    {
      person: "Perfect, thank you!",
      agent: "You're welcome. Have a great day!",
      latency: parts(160, 55, 190, 105, 40),
    },
  ];
}

const seedTurns = (): VoiceTurn[] =>
  seedExchanges().flatMap((exchange, index) => [
    { id: `old-p${index}`, speaker: "person" as const, text: exchange.person },
    {
      id: `old-a${index}`,
      speaker: "agent" as const,
      text: exchange.agent,
      latency: exchange.latency,
    },
  ]);

function settings(): VoiceSettingsSection[] {
  return [
    {
      title: "Call",
      items: [
        {
          id: "transcript",
          label: "Show transcript",
          checked: true,
          icon: Icon(ICONS.transcript),
        },
        { id: "noise", label: "Noise reduction", checked: true, icon: Icon(ICONS.noise) },
        { id: "record", label: "Record call", checked: false, icon: Icon(ICONS.record) },
      ],
    },
    {
      title: "Latency budget",
      items: [600, 800, 1000].map((ms) => ({
        id: `budget-${String(ms)}`,
        label: `${ms.toLocaleString("en-US")} ms`,
        checked: ms === 800,
        icon: Icon(ICONS.budget),
      })),
    },
    {
      items: [
        { id: "copy", label: "Copy transcript", icon: Icon(ICONS.copy) },
        { id: "download", label: "Download recording", icon: Icon(ICONS.download) },
      ],
    },
  ];
}

/* The last seconds before the card opened, one sample every 90 ms. */
const waveAt = (at: number) =>
  0.3 + 0.55 * Math.abs(Math.sin(at * 0.9)) * (0.7 + 0.3 * Math.abs(Math.sin(at * 2.3)));
const spikeAt = (at: number): boolean => at % 4 === 3;

const initialLevels = Array.from({ length: 90 }, (_, index) => {
  if (index < 34) return { person: spikeAt(index) ? 0.08 : waveAt(index), agent: 0 };
  if (index < 42) return { person: 0, agent: 0 };
  if (index < 80) return { person: 0, agent: spikeAt(index) ? 0.1 : waveAt(index + 5) };
  return { person: 0, agent: 0 };
});

const wordsOf = (text: string): string[] => text.match(/\S+\s*/g) ?? [];

function delay(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<void>();
  window.setTimeout(resolve, ms);
  return promise;
}

/* Five small builders keep the talk loop readable; each returns a fresh turn. */
function retexted(turn: VoiceTurn, text: string): VoiceTurn {
  return { ...turn, text };
}

function spokenTo(turn: VoiceTurn, spoken: number): VoiceTurn {
  return { ...turn, spoken };
}

function cutShort(turn: VoiceTurn): VoiceTurn {
  return { ...turn, interrupted: true };
}

export default defineComponent({
  name: "DzPage",
  setup() {
    const turns = shallowRef<VoiceTurn[]>(seedTurns());
    const status = ref<VoiceStatus>("listening");
    const levels = ref<{ person: number; agent: number }>({ person: 0, agent: 0 });
    const paused = ref(false);
    const startedAt = ref(0);
    const run = ref(0);
    const frozen = ref(false);
    const interrupt = ref(false);
    const bare = new URLSearchParams(location.search).get("bare") === "1";

    onMounted(() => {
      startedAt.value = Date.now() - 96_000;
    });

    const wait = async (ms: number, alive: () => boolean) => {
      let left = ms;
      while (left > 0 && alive()) {
        const step = Math.min(left, 40);
        await delay(step);
        if (!paused.value) left -= step;
      }
    };

    watch(
      [run, frozen],
      (_values, _old, onCleanup) => {
        if (frozen.value || bare) return;
        let live = true;
        const alive = () => live;
        const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

        const level = (index: number, elapsed: number) =>
          0.3 + 0.62 * Math.abs(Math.sin(elapsed / 95 + index * 1.7)) * (0.6 + 0.4 * Math.random());

        const speakPerson = async (id: string, text: string) => {
          status.value = "listening";
          turns.value = [...turns.value, { id, speaker: "person", text: "" }];
          const words = wordsOf(text);
          for (let index = 0; index < words.length; index += 1) {
            const spoken = words
              .slice(0, index + 1)
              .join("")
              .trim();
            turns.value = turns.value.map((turn) =>
              turn.id === id ? retexted(turn, spoken) : turn,
            );
            const start = performance.now();
            while (performance.now() - start < 300) {
              if (!live) return;
              levels.value = {
                person: reduced ? 0.5 : level(index, performance.now() - start),
                agent: 0,
              };
              await wait(45, alive);
            }
            levels.value = { person: 0.08, agent: 0 };
            await wait(40, alive);
          }
          levels.value = { person: 0, agent: 0 };
        };

        const speakAgent = async (id: string, exchange: Exchange) => {
          const words = wordsOf(exchange.agent);
          const total = exchange.latency.reduce((sum, part) => sum + part.ms, 0);
          const first = exchange.latency[0]?.ms ?? 0;
          await wait(first, alive);
          if (!live) return;
          status.value = "thinking";
          await wait(total - first, alive);
          if (!live) return;
          turns.value = [
            ...turns.value,
            {
              id,
              speaker: "agent",
              text: exchange.agent,
              spoken: 0,
              latency: exchange.latency,
            },
          ];
          status.value = "speaking";
          interrupt.value = false;
          let spoken = 0;
          const cut = exchange.cutAt ? Math.round(words.length * exchange.cutAt) : Infinity;
          for (let index = 0; index < words.length; index += 1) {
            spoken += words[index]!.length;
            turns.value = turns.value.map((turn) =>
              turn.id === id ? spokenTo(turn, spoken) : turn,
            );
            const start = performance.now();
            while (performance.now() - start < 260) {
              if (!live) return;
              levels.value = {
                person: 0,
                agent: reduced
                  ? 0.6
                  : Math.min(1, level(index + 3, performance.now() - start) * 1.15),
              };
              await wait(45, alive);
            }
            levels.value = { person: 0, agent: 0.08 };
            await wait(30, alive);
            if (index + 1 >= cut || interrupt.value) {
              interrupt.value = false;
              turns.value = turns.value.map((turn) => (turn.id === id ? cutShort(turn) : turn));
              status.value = "listening";
              for (let step = 1; step <= 6; step += 1) {
                levels.value = { person: 0.2 + step * 0.08, agent: Math.max(0, 0.5 - step * 0.09) };
                await wait(45, alive);
              }
              return;
            }
          }
          levels.value = { person: 0, agent: 0 };
        };

        const play = async () => {
          paused.value = false;
          if (run.value > 0) {
            turns.value = seedTurns();
            startedAt.value = Date.now() - 96_000;
          }
          status.value = "listening";
          await wait(700, alive);
          for (const [index, exchange] of script().entries()) {
            if (!live) return;
            await speakPerson(`p${index}`, exchange.person);
            if (!live) return;
            await speakAgent(`a${index}`, exchange);
          }
          if (!live) return;
          levels.value = { person: 0, agent: 0 };
          await wait(900, alive);
          status.value = "ended";
          await wait(3200, alive);
          if (live) run.value += 1;
        };
        void play();

        onCleanup(() => {
          live = false;
        });
      },
      { immediate: true },
    );

    onScopeDispose(() => {
      frozen.value = true;
    });

    const freeze = (target: EventTarget | null) => {
      if (target instanceof Element && target.closest("button")) return;
      frozen.value = true;
    };

    return () =>
      h(
        "div",
        {
          class: "gallery-stack",
          style: { maxWidth: "480px" },
          onPointerdownCapture: (event: Event) => freeze(event.target),
          onPointercancelCapture: (event: Event) => freeze(event.target),
          onKeydownCapture: (event: Event) => freeze(event.target),
        },
        [
          h(VoiceSession, {
            agent: { id: "atlas", name: "Atlas" },
            subtitle: "Billing support",
            personName: "Maya",
            personAvatar: AVATAR,
            status: status.value,
            turns: turns.value,
            levels: levels.value,
            initialLevels,
            startedAt: startedAt.value,
            budgetMs: 800,
            settings: settings(),
            paused: paused.value,
            onPauseChange: (next: boolean) => {
              paused.value = next;
            },
            onBargeIn: () => {
              interrupt.value = true;
            },
          }),
        ],
      );
  },
});
