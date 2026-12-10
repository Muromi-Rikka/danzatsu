import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  afterNextRender,
  computed,
  effect,
  signal,
  viewChild,
} from "@angular/core";
import { VoiceSession } from "@danzatsu/agent-ui-blocks-angular/voice-session";
import type {
  VoiceLatencyPart,
  VoiceSettingsSection,
  VoiceStatus,
  VoiceTurn,
} from "@danzatsu/agent-ui-blocks-angular/voice-session";

const AVATAR =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 40 40'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop stop-color='%23d9d2c7'/%3E%3Cstop offset='1' stop-color='%23b9afa1'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='40' height='40' fill='url(%23g)'/%3E%3Ccircle cx='20' cy='15' r='7' fill='%236a6258'/%3E%3Cpath d='M6 40c0-8 6-13 14-13s14 5 14 13z' fill='%236a6258'/%3E%3C/svg%3E";

interface Exchange {
  person: string;
  agent: string;
  latency: (icon: Record<string, TemplateRef<unknown>>) => VoiceLatencyPart[];
  cutAt?: number;
}

const parts = (
  endpoint: number,
  transcribe: number,
  model: number,
  voice: number,
  network: number,
  icons: Record<string, TemplateRef<unknown>>,
): VoiceLatencyPart[] => [
  { id: `e-${endpoint}`, label: "Endpoint", ms: endpoint, icon: icons["endpoint"] },
  { id: `t-${transcribe}`, label: "Transcribe", ms: transcribe, icon: icons["transcribe"] },
  { id: `m-${model}`, label: "Model", ms: model, icon: icons["model"] },
  { id: `v-${voice}`, label: "Voice", ms: voice, icon: icons["voice"] },
  { id: `n-${network}`, label: "Network", ms: network, icon: icons["network"] },
];

const SEED_EXCHANGES: Exchange[] = [
  {
    person: "Hi, I have a question about my bill.",
    agent: "Of course, Maya. What would you like to know?",
    latency: (icons) => parts(170, 65, 230, 120, 45, icons),
  },
  {
    person: "It shows a charge I don't recognise.",
    agent: "Let me look that up for you.",
    latency: (icons) => parts(180, 70, 190, 110, 40, icons),
  },
  {
    person: "It's from March, around the fifth.",
    agent: "I found it – that is your annual plan renewal.",
    latency: (icons) => parts(190, 75, 300, 115, 50, icons),
  },
  {
    person: "But I switched to monthly in February.",
    agent: "You're right, the switch went through on February 12.",
    latency: (icons) => parts(200, 80, 470, 140, 55, icons),
  },
  {
    person: "So why was I charged for the year?",
    agent: "The renewal ran before the switch was applied. I'll fix that.",
    latency: (icons) => parts(175, 70, 220, 115, 45, icons),
  },
];

const SCRIPT: Exchange[] = [
  {
    person: "Thanks. I think April was charged twice too.",
    agent:
      "I can see both April charges. The second one is a duplicate, so I'll refund it right away.",
    latency: (icons) => parts(180, 70, 210, 120, 45, icons),
  },
  {
    person: "Great. How long does the refund take?",
    agent:
      "Refunds usually land in three to five business days, depending on your bank. You'll also get an email as soon as it is on its way, and if nothing shows up by Friday just reply to it.",
    latency: (icons) => parts(190, 80, 560, 170, 60, icons),
    cutAt: 0.5,
  },
  {
    person: "Sorry, could you send that email to my work address instead?",
    agent: "Of course. I've switched it to your work address and sent the confirmation there.",
    latency: (icons) => parts(170, 60, 230, 110, 40, icons),
  },
  {
    person: "Perfect, thank you!",
    agent: "You're welcome. Have a great day!",
    latency: (icons) => parts(160, 55, 190, 105, 40, icons),
  },
];

/* The last seconds before the card opened, one sample every 90 ms. */
const waveAt = (at: number): number =>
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

@Component({
  selector: "dz-page",
  imports: [VoiceSession],
  styles: [":host { display: contents; }"],
  template: `
    <div
      class="gallery-stack"
      style="max-width: 480px"
      (pointerdown)="freeze($event)"
      (pointercancel)="freeze($event)"
      (keydown)="freeze($event)"
    >
      <dz-voice-session
        [agent]="agent"
        subtitle="Billing support"
        personName="Maya"
        [personAvatar]="avatar"
        [status]="status()"
        [turns]="turns()"
        [levels]="levels()"
        [initialLevels]="initialLevels"
        [startedAt]="startedAt()"
        [budgetMs]="800"
        [settings]="sections()"
        [paused]="paused()"
        (onPauseChange)="paused.set($event)"
        [onBargeIn]="bargeIn"
      />
    </div>

    <ng-template #endpoint>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />
        <path d="M9.5 9.5h5v5h-5z" />
      </svg>
    </ng-template>
    <ng-template #transcribe>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M4 6h16" />
        <path d="M4 12h11" />
        <path d="M4 18h7" />
      </svg>
    </ng-template>
    <ng-template #model>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
        <path d="M9.5 3v3M14.5 3v3M9.5 18v3M14.5 18v3M3 9.5h3M3 14.5h3M18 9.5h3M18 14.5h3" />
      </svg>
    </ng-template>
    <ng-template #voice>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z" />
        <path d="M15.5 9a4 4 0 0 1 0 6" />
        <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
      </svg>
    </ng-template>
    <ng-template #network>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />
        <path d="M3 12h18" />
        <path d="M12 3c2.4 2.6 3.6 5.6 3.6 9s-1.2 6.4-3.6 9c-2.4-2.6-3.6-5.6-3.6-9S9.6 5.6 12 3z" />
      </svg>
    </ng-template>

    <ng-template #transcript>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M4 6h16" />
        <path d="M4 12h11" />
        <path d="M4 18h7" />
      </svg>
    </ng-template>
    <ng-template #noise>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M3 12h2" />
        <path d="M7 8v8" />
        <path d="M11 5v14" />
        <path d="M15 9v6" />
        <path d="M19 11v2" />
        <path d="M21 12h0" />
      </svg>
    </ng-template>
    <ng-template #record>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />
        <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" />
      </svg>
    </ng-template>
    <ng-template #budget>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M3.5 15a8.5 8.5 0 1 1 17 0" />
        <path d="M12 15l3.5-4.5" />
        <path d="M12 16a1 1 0 1 0 0-2 1 1 0 0 0 0 2z" />
      </svg>
    </ng-template>
    <ng-template #copy>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M9 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z" />
        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
      </svg>
    </ng-template>
    <ng-template #download>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.6"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M12 3v12" />
        <path d="M7 10l5 5 5-5" />
        <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly agent = { id: "atlas", name: "Atlas" };
  protected readonly avatar = AVATAR;
  protected readonly initialLevels = initialLevels;

  private readonly endpointIcon = viewChild<TemplateRef<unknown>>("endpoint");
  private readonly transcribeIcon = viewChild<TemplateRef<unknown>>("transcribe");
  private readonly modelIcon = viewChild<TemplateRef<unknown>>("model");
  private readonly voiceIcon = viewChild<TemplateRef<unknown>>("voice");
  private readonly networkIcon = viewChild<TemplateRef<unknown>>("network");
  private readonly transcriptIcon = viewChild<TemplateRef<unknown>>("transcript");
  private readonly noiseIcon = viewChild<TemplateRef<unknown>>("noise");
  private readonly recordIcon = viewChild<TemplateRef<unknown>>("record");
  private readonly budgetIcon = viewChild<TemplateRef<unknown>>("budget");
  private readonly copyIcon = viewChild<TemplateRef<unknown>>("copy");
  private readonly downloadIcon = viewChild<TemplateRef<unknown>>("download");

  private readonly icons = computed<Record<string, TemplateRef<unknown>>>(() => {
    const entries: [string, TemplateRef<unknown> | undefined][] = [
      ["endpoint", this.endpointIcon()],
      ["transcribe", this.transcribeIcon()],
      ["model", this.modelIcon()],
      ["voice", this.voiceIcon()],
      ["network", this.networkIcon()],
    ];
    const icons: Record<string, TemplateRef<unknown>> = {};
    for (const [key, icon] of entries) {
      if (icon) icons[key] = icon;
    }
    return icons;
  });

  private readonly seed = computed<VoiceTurn[]>(() => {
    const icons = this.icons();
    return SEED_EXCHANGES.flatMap((exchange, index) => [
      { id: `old-p${index}`, speaker: "person" as const, text: exchange.person },
      {
        id: `old-a${index}`,
        speaker: "agent" as const,
        text: exchange.agent,
        latency: exchange.latency(icons),
      },
    ]);
  });

  protected readonly turns = signal<VoiceTurn[]>([]);
  protected readonly status = signal<VoiceStatus>("listening");
  protected readonly levels = signal<{ person: number; agent: number }>({ person: 0, agent: 0 });
  protected readonly paused = signal(false);
  protected readonly startedAt = signal(0);
  protected readonly frozen = signal(false);
  protected readonly sections = computed<VoiceSettingsSection[]>(() => [
    {
      title: "Call",
      items: [
        {
          id: "transcript",
          label: "Show transcript",
          checked: true,
          icon: this.transcriptIcon(),
        },
        {
          id: "noise",
          label: "Noise reduction",
          checked: true,
          icon: this.noiseIcon(),
        },
        {
          id: "record",
          label: "Record call",
          checked: false,
          icon: this.recordIcon(),
        },
      ],
    },
    {
      title: "Latency budget",
      items: [600, 800, 1000].map((ms) => ({
        id: `budget-${String(ms)}`,
        label: `${ms.toLocaleString("en-US")} ms`,
        checked: ms === 800,
        icon: this.budgetIcon(),
      })),
    },
    {
      items: [
        { id: "copy", label: "Copy transcript", icon: this.copyIcon() },
        {
          id: "download",
          label: "Download recording",
          icon: this.downloadIcon(),
        },
      ],
    },
  ]);

  private readonly run = signal(0);
  private pausedRef = false;
  private interruptRef = false;
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";

  protected readonly bargeIn = (): void => {
    this.interruptRef = true;
  };

  constructor() {
    this.startedAt.set(Date.now() - 96_000);

    afterNextRender(() => this.turns.set(this.seed()));

    effect(() => {
      this.pausedRef = this.paused();
    });

    effect((onCleanup) => {
      const run = this.run();
      const frozen = this.frozen();
      if (frozen || this.bare) return;
      const alive = { current: true };
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

      const wait = async (ms: number): Promise<void> => {
        let left = ms;
        while (left > 0 && alive.current) {
          const step = Math.min(left, 40);
          await delay(step);
          if (!this.pausedRef) left -= step;
        }
      };

      const level = (index: number, elapsed: number): number =>
        0.3 + 0.62 * Math.abs(Math.sin(elapsed / 95 + index * 1.7)) * (0.6 + 0.4 * Math.random());

      const speakPerson = async (id: string, text: string): Promise<void> => {
        this.status.set("listening");
        this.turns.update((list) => [...list, { id, speaker: "person", text: "" }]);
        const words = wordsOf(text);
        for (let index = 0; index < words.length; index += 1) {
          const spoken = words
            .slice(0, index + 1)
            .join("")
            .trim();
          this.turns.update((list) =>
            list.map((turn) => (turn.id === id ? { ...turn, text: spoken } : turn)),
          );
          const start = performance.now();
          while (performance.now() - start < 300) {
            if (!alive.current) return;
            this.levels.set({
              person: reduced ? 0.5 : level(index, performance.now() - start),
              agent: 0,
            });
            await wait(45);
          }
          this.levels.set({ person: 0.08, agent: 0 });
          await wait(40);
        }
        this.levels.set({ person: 0, agent: 0 });
      };

      const speakAgent = async (id: string, exchange: Exchange): Promise<void> => {
        const words = wordsOf(exchange.agent);
        const latency = exchange.latency(this.icons());
        const total = latency.reduce((sum, part) => sum + part.ms, 0);
        const first = latency[0]?.ms ?? 0;
        await wait(first);
        if (!alive.current) return;
        this.status.set("thinking");
        await wait(total - first);
        if (!alive.current) return;
        this.turns.update((list) => [
          ...list,
          {
            id,
            speaker: "agent",
            text: exchange.agent,
            spoken: 0,
            latency,
          },
        ]);
        this.status.set("speaking");
        this.interruptRef = false;
        let spoken = 0;
        const cut = exchange.cutAt ? Math.round(words.length * exchange.cutAt) : Infinity;
        for (let index = 0; index < words.length; index += 1) {
          spoken += (words[index] ?? "").length;
          this.turns.update((list) =>
            list.map((turn) => (turn.id === id ? { ...turn, spoken } : turn)),
          );
          const start = performance.now();
          while (performance.now() - start < 260) {
            if (!alive.current) return;
            this.levels.set({
              person: 0,
              agent: reduced
                ? 0.6
                : Math.min(1, level(index + 3, performance.now() - start) * 1.15),
            });
            await wait(45);
          }
          this.levels.set({ person: 0, agent: 0.08 });
          await wait(30);
          if (index + 1 >= cut || this.interruptRef) {
            this.interruptRef = false;
            this.turns.update((list) =>
              list.map((turn) => (turn.id === id ? { ...turn, interrupted: true } : turn)),
            );
            this.status.set("listening");
            for (let step = 1; step <= 6; step += 1) {
              this.levels.set({
                person: 0.2 + step * 0.08,
                agent: Math.max(0, 0.5 - step * 0.09),
              });
              await wait(45);
            }
            return;
          }
        }
        this.levels.set({ person: 0, agent: 0 });
      };

      const play = async (): Promise<void> => {
        this.paused.set(false);
        if (run > 0) {
          this.turns.set(this.seed());
          this.startedAt.set(Date.now() - 96_000);
        }
        this.status.set("listening");
        await wait(700);
        for (const [index, exchange] of SCRIPT.entries()) {
          if (!alive.current) return;
          await speakPerson(`p${index}`, exchange.person);
          if (!alive.current) return;
          await speakAgent(`a${index}`, exchange);
        }
        if (!alive.current) return;
        this.levels.set({ person: 0, agent: 0 });
        await wait(900);
        this.status.set("ended");
        await wait(3200);
        if (alive.current) this.run.update((value) => value + 1);
      };
      void play();

      onCleanup(() => {
        alive.current = false;
      });
    });
  }

  protected freeze(target: EventTarget | null): void {
    if (target instanceof Element && target.closest("button")) return;
    this.frozen.set(true);
  }
}
