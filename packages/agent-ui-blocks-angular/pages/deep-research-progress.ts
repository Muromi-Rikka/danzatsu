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
import { DeepResearchProgress } from "@danzatsu/agent-ui-blocks-angular/deep-research-progress";
import type {
  ResearchSection,
  ResearchSource,
  ResearchSectionStatus,
} from "@danzatsu/agent-ui-blocks-angular/deep-research-progress";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

interface SourceSpec extends ResearchSource {
  sections: string[];
}

const QUESTION = "How are SaaS companies pricing AI agents in 2026?";

const SECTION_TITLES: Record<string, string> = {
  s1: "Pricing models in use",
  s2: "What the big platforms charge",
  s3: "Paying per outcome",
  s4: "Model costs and margins",
  s5: "What to recommend",
};

type Beat =
  | { add: string[] }
  | { read: string; words: number }
  | { done: string; summary: string }
  | { skip: string }
  | { end: true };

const BEATS: Beat[] = [
  { add: ["stripe", "github", "figma", "vercel", "salesforce", "hubspot"] },
  { read: "stripe", words: 180 },
  { read: "github", words: 150 },
  { read: "figma", words: 120 },
  { read: "vercel", words: 130 },
  { done: "s1", summary: "Seats give way to included credits plus usage" },
  {
    add: ["notion", "linear", "medium", "intercom", "report", "openai", "claude", "gemini", "yc"],
  },
  { read: "salesforce", words: 170 },
  { read: "hubspot", words: 140 },
  { read: "notion", words: 110 },
  { read: "linear", words: 100 },
  { done: "s2", summary: "Agents bundled into business plans, credits on top" },
  { skip: "medium" },
  { read: "intercom", words: 160 },
  { read: "report", words: 190 },
  { done: "s3", summary: "Per resolved task, still rare but growing" },
  { read: "openai", words: 120 },
  { read: "claude", words: 130 },
  { read: "gemini", words: 110 },
  { done: "s4", summary: "Caching and batching keep model costs in check" },
  { read: "yc", words: 240 },
  { done: "s5", summary: "A base fee, credits included, outcomes on top" },
  { end: true },
];

const READ_DELAY = 380;
const SETTLE_DELAY = 1700;
const STEP_DELAY = 650;
const DONE_HOLD = 5200;
const STOPPED_HOLD = 2600;

interface RunState {
  sources: ResearchSource[];
  sections: ResearchSection[];
  step: number;
  status: "running" | "done" | "stopped";
  reading?: string;
}

const baseSections = (): ResearchSection[] =>
  Object.entries(SECTION_TITLES).map(([id, title]) => ({
    id,
    title,
    status: "queued" as ResearchSectionStatus,
  }));

@Component({
  selector: "dz-page",
  imports: [DeepResearchProgress, ModelMark],
  template: `
    <div
      class="gallery-stack"
      (pointerdown)="freeze()"
      (pointercancel)="freeze()"
      (keydown)="freeze()"
    >
      <dz-deep-research-progress
        [question]="QUESTION"
        [agent]="agent()"
        [sources]="run().sources"
        [sections]="run().sections"
        [elapsed]="elapsed()"
        [status]="run().status"
        [onStop]="stop"
        [onDeeper]="deeper"
        [onOpen]="open"
      />
    </div>
    <ng-template #stripeLogo>
      <svg viewBox="-1.45 -1.45 26.9 26.9" aria-hidden="true">
        <rect x="-2" y="-2" width="28" height="28" fill="#635BFF"></rect>
        <path
          fill="#fff"
          transform="translate(5 5) scale(0.5833)"
          d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
        ></path>
      </svg>
    </ng-template>
    <ng-template #githubLogo>
      <svg viewBox="0 0 24 24" fill="#181717" aria-hidden="true">
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        ></path>
      </svg>
    </ng-template>
    <ng-template #figmaLogo>
      <svg viewBox="0 0 38 57" aria-hidden="true">
        <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE"></path>
        <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83"></path>
        <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262"></path>
        <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E"></path>
        <path
          d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z"
          fill="#A259FF"
        ></path>
      </svg>
    </ng-template>
    <ng-template #vercelLogo>
      <svg viewBox="0 0 24 24" fill="#000" aria-hidden="true">
        <path d="M24 22.525H0l12-21.05 12 21.05z"></path>
      </svg>
    </ng-template>
    <ng-template #salesforceLogo>
      <svg viewBox="0 0 24 24" fill="#00A1E0" aria-hidden="true">
        <path
          d="M10.006 5.415a4.195 4.195 0 013.045-1.306c1.56 0 2.954.9 3.69 2.205.63-.3 1.35-.45 2.1-.45 2.85 0 5.159 2.34 5.159 5.22s-2.31 5.22-5.176 5.22c-.345 0-.69-.044-1.02-.104a3.75 3.75 0 01-3.3 1.95c-.6 0-1.155-.15-1.65-.375A4.314 4.314 0 018.88 20.4a4.302 4.302 0 01-4.05-2.82c-.27.062-.54.076-.825.076-2.204 0-4.005-1.8-4.005-4.05 0-1.5.811-2.805 2.01-3.51-.255-.57-.39-1.2-.39-1.846 0-2.58 2.1-4.65 4.65-4.65 1.53 0 2.85.705 3.72 1.8"
        ></path>
      </svg>
    </ng-template>
    <ng-template #hubspotLogo>
      <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
        <path
          d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z"
        ></path>
      </svg>
    </ng-template>
    <ng-template #notionLogo>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
        ></path>
      </svg>
    </ng-template>
    <ng-template #claudeMark>
      <dz-model-mark vendor="claude" />
    </ng-template>
    <ng-template #openaiMark>
      <dz-model-mark vendor="openai" />
    </ng-template>
    <ng-template #geminiMark>
      <dz-model-mark vendor="gemini" />
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly QUESTION = QUESTION;
  protected readonly elapsed = signal(74);
  protected readonly frozen = signal(false);
  protected readonly run = signal<RunState>({
    sources: [],
    sections: baseSections(),
    step: 0,
    status: "running",
  });

  private readonly stripeLogo = viewChild<TemplateRef<unknown>>("stripeLogo");
  private readonly githubLogo = viewChild<TemplateRef<unknown>>("githubLogo");
  private readonly figmaLogo = viewChild<TemplateRef<unknown>>("figmaLogo");
  private readonly vercelLogo = viewChild<TemplateRef<unknown>>("vercelLogo");
  private readonly salesforceLogo = viewChild<TemplateRef<unknown>>("salesforceLogo");
  private readonly hubspotLogo = viewChild<TemplateRef<unknown>>("hubspotLogo");
  private readonly notionLogo = viewChild<TemplateRef<unknown>>("notionLogo");
  private readonly claudeMark = viewChild<TemplateRef<unknown>>("claudeMark");
  private readonly openaiMark = viewChild<TemplateRef<unknown>>("openaiMark");
  private readonly geminiMark = viewChild<TemplateRef<unknown>>("geminiMark");

  private readonly logos = computed<Record<string, TemplateRef<unknown> | undefined>>(() => ({
    stripe: this.stripeLogo(),
    github: this.githubLogo(),
    figma: this.figmaLogo(),
    vercel: this.vercelLogo(),
    salesforce: this.salesforceLogo(),
    hubspot: this.hubspotLogo(),
    notion: this.notionLogo(),
    claude: this.claudeMark(),
    openai: this.openaiMark(),
    gemini: this.geminiMark(),
  }));

  private readonly specs = computed<Record<string, SourceSpec>>(() => {
    const logos = this.logos();
    const spec = (
      id: string,
      title: string,
      domain: string,
      sections: string[],
      extra: Partial<ResearchSource> = {},
    ): SourceSpec => ({ id, title, domain, status: "queued", sections, ...extra });
    return {
      stripe: spec("stripe", "Billing for AI products", "stripe.com", ["s1", "s4"], {
        logo: logos["stripe"],
        full: true,
        quote:
          "Most AI companies we work with now combine a platform fee with usage – credits that roll over keep customers from rationing the product.",
        mark: "a platform fee with usage",
      }),
      github: spec("github", "Premium requests in Copilot", "github.blog", ["s1", "s2"], {
        logo: logos["github"],
        quote:
          "Every plan includes a monthly allowance of premium requests; agent mode and the strongest models draw from it.",
        mark: "monthly allowance of premium requests",
      }),
      figma: spec("figma", "AI credits on every plan", "figma.com", ["s1"], {
        logo: logos["figma"],
        quote: "Seats come with AI credits each month, and teams can buy more when they run out.",
        mark: "AI credits each month",
      }),
      vercel: spec("vercel", "v0 moves to credits", "vercel.com", ["s1"], {
        logo: logos["vercel"],
        quote:
          "Instead of message limits, v0 now charges by the tokens each generation uses, from a monthly credit balance.",
        mark: "charges by the tokens",
      }),
      salesforce: spec("salesforce", "Agentforce pricing", "salesforce.com", ["s2", "s3"], {
        logo: logos["salesforce"],
        quote:
          "Customers pay per conversation the agent handles, or buy flex credits that cover every action it takes.",
        mark: "per conversation",
      }),
      hubspot: spec("hubspot", "Breeze agents and credits", "hubspot.com", ["s2"], {
        logo: logos["hubspot"],
        quote: "Breeze agents are included in paid hubs and draw from shared HubSpot credits.",
        mark: "shared HubSpot credits",
      }),
      notion: spec("notion", "Notion AI in Business", "notion.com", ["s2"], {
        logo: logos["notion"],
        quote: "AI agents are now part of the Business plan – no separate add-on.",
        mark: "part of the Business plan",
      }),
      linear: spec("linear", "Agents in Linear", "linear.app", ["s2"], {
        color: "#5E6AD2",
        quote: "Agents are workspace members and don't take a paid seat.",
        mark: "don't take a paid seat",
      }),
      medium: spec("medium", "10 pricing hacks for AI", "medium.com", ["s1"], {
        color: "#000000",
        full: true,
      }),
      intercom: spec("intercom", "Fin's price per resolution", "intercom.com", ["s3"], {
        color: "#1F8DED",
        full: true,
        quote:
          "You pay only when Fin resolves a conversation – if the customer asks for a person, it's free.",
        mark: "only when Fin resolves",
      }),
      report: spec("report", "Agentic pricing report 2026", "gartner.com · PDF", ["s3", "s5"], {
        color: "#EC1C24",
        full: true,
        quote:
          "By 2027, a third of agentic products will price at least part of their offer on outcomes rather than access.",
        mark: "on outcomes rather than access",
      }),
      openai: spec("openai", "API pricing", "openai.com", ["s4"], {
        logo: logos["openai"],
        quote: "Cached input is billed at a tenth of the regular input price.",
        mark: "a tenth",
      }),
      claude: spec("claude", "Claude pricing", "claude.com", ["s4"], {
        logo: logos["claude"],
        quote: "Batch requests cost half, and prompt caching cuts repeated context sharply.",
        mark: "Batch requests cost half",
      }),
      gemini: spec("gemini", "Gemini API pricing", "ai.google.dev", ["s4"], {
        logo: logos["gemini"],
        quote: "Flash models are priced for high-volume agents that make many small calls.",
        mark: "high-volume agents",
      }),
      yc: spec("yc", "Pricing AI agents like labor", "ycombinator.com", ["s5"], {
        color: "#F0652F",
        full: true,
        quote:
          "The winners price close to the work done, but keep a predictable base so buyers can budget.",
        mark: "a predictable base",
      }),
    };
  });

  protected readonly agent = computed(() => ({
    id: "research",
    name: "Research agent",
    model: "Claude Opus 5.5",
    logo: this.claudeMark(),
  }));

  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";

  private readonly runStatus = computed(() => this.run().status);

  constructor() {
    afterNextRender(() => this.run.set(this.seed()));

    effect((onCleanup) => {
      if (this.bare || this.frozen() || this.runStatus() !== "running") return;
      const timer = window.setInterval(() => this.elapsed.update((value) => value + 1), 1000);
      onCleanup(() => window.clearInterval(timer));
    });

    effect((onCleanup) => {
      const state = this.run();
      if (this.bare || this.frozen()) return;
      if (state.status !== "running") {
        const timer = window.setTimeout(
          () => {
            this.elapsed.set(74);
            this.run.set(this.seed());
          },
          state.status === "done" ? DONE_HOLD : STOPPED_HOLD,
        );
        onCleanup(() => window.clearTimeout(timer));
        return;
      }
      const beat = BEATS[state.step];
      if (!beat) return;
      if ("read" in beat && state.reading !== beat.read) {
        const timer = window.setTimeout(
          () => this.run.update((current) => this.beginRead(current, beat.read)),
          READ_DELAY,
        );
        onCleanup(() => window.clearTimeout(timer));
        return;
      }
      const timer = window.setTimeout(
        () => this.run.update((current) => this.beat(current, beat)),
        "read" in beat ? SETTLE_DELAY : STEP_DELAY,
      );
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  protected freeze(): void {
    this.frozen.set(true);
  }

  protected readonly stop = (): void => {
    this.freeze();
    this.run.update((current) => ({
      ...current,
      status: "stopped",
      reading: undefined,
      sources: current.sources.map((entry) =>
        entry.status === "reading" ? { ...entry, status: "queued" } : entry,
      ),
    }));
  };

  protected readonly deeper = (id: string): void => {
    this.freeze();
    this.run.update((current) => ({
      ...current,
      sections: current.sections.map((entry) =>
        entry.id === id ? { ...entry, deeper: true } : entry,
      ),
    }));
  };

  protected readonly open = (): void => {
    this.freeze();
    this.elapsed.set(74);
    this.run.set(this.seed());
  };

  private queued(id: string): ResearchSource {
    return { ...this.specs()[id]!, status: "queued" };
  }

  private firstOpenSection(state: RunState, id: string): string | undefined {
    return this.specs()[id]?.sections.find(
      (sectionId) => state.sections.find((entry) => entry.id === sectionId)?.status !== "done",
    );
  }

  private beginRead(state: RunState, id: string): RunState {
    const target = this.firstOpenSection(state, id);
    return {
      ...state,
      reading: id,
      sources: state.sources.map((entry) =>
        entry.id === id ? { ...entry, status: "reading" } : entry,
      ),
      sections: state.sections.map((entry) =>
        entry.id === target && entry.status === "queued"
          ? { ...entry, status: "writing", summary: undefined }
          : entry,
      ),
    };
  }

  private beat(state: RunState, beat: Beat): RunState {
    if ("add" in beat) {
      return {
        ...state,
        step: state.step + 1,
        sources: [...state.sources, ...beat.add.map((id) => this.queued(id))],
      };
    }
    if ("skip" in beat) {
      return {
        ...state,
        step: state.step + 1,
        sources: state.sources.map((entry) =>
          entry.id === beat.skip ? { ...entry, status: "skipped" } : entry,
        ),
      };
    }
    if ("done" in beat) {
      return {
        ...state,
        step: state.step + 1,
        sections: state.sections.map((entry) =>
          entry.id === beat.done ? { ...entry, status: "done", summary: beat.summary } : entry,
        ),
      };
    }
    if ("end" in beat) {
      return { ...state, step: state.step + 1, status: "done" };
    }
    const target = this.firstOpenSection(state, beat.read);
    const feeds = this.specs()[beat.read]?.sections ?? [];
    return {
      ...state,
      step: state.step + 1,
      reading: undefined,
      sources: state.sources.map((entry) =>
        entry.id === beat.read ? { ...entry, status: "read" } : entry,
      ),
      sections: state.sections.map((entry) => {
        if (!feeds.includes(entry.id)) return entry;
        const cites = [...(entry.cites ?? []), beat.read];
        if (entry.id !== target) return { ...entry, cites };
        return {
          ...entry,
          cites,
          words: (entry.words ?? 0) + beat.words,
          status: entry.status === "queued" ? "writing" : entry.status,
        };
      }),
    };
  }

  private seed(): RunState {
    let state: RunState = {
      sources: [],
      sections: baseSections(),
      step: 0,
      status: "running",
    };
    for (let step = 0; step <= 4; step += 1) {
      state = this.beat(state, BEATS[step]!);
    }
    return state;
  }
}
