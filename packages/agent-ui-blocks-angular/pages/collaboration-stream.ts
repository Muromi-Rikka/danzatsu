import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { CollaborationStream } from "@danzatsu/agent-ui-blocks-angular/collaboration-stream";
import type {
  StreamAgent,
  StreamAttachment,
  StreamMessage,
  StreamSend,
} from "@danzatsu/agent-ui-blocks-angular/collaboration-stream";

type IconKey = "search" | "notion" | "figma" | "globe" | "github" | "stripe";

const SEARCH_CALLS: StreamAttachment = {
  label: "web_search ×6",
  kind: "tool",
  meta: "6 calls",
  preview:
    '"linear pricing per seat 2026"\n"notion plus plan price per member"\n"figma professional seat price"\n"linear free plan limits"\n"notion free plan guest limit"\n"figma starter plan files limit"',
};

const PRICING_TABLE: StreamAttachment = {
  label: "pricing-table.csv",
  meta: "4 rows",
  preview:
    "Product,Free tier,Per seat,Annual\nLinear,250 issues,$10,$8\nNotion,10 guests,$12,$10\nFigma,3 files,$15,$12\nOurs,No seat limit,$12,$10",
};

const PLANS_COPY: StreamAttachment = {
  label: "plans-copy.md",
  meta: "1 KB",
  preview:
    "# Plans\n\nFree – Everything you need to start. No seat limit.\nPro – For people who ship every day. $12 per seat.\nTeam – Everything, together – for teams of 3 and more.\n\nFootnote: prices per seat and month, billed yearly.",
};

const AGENTS: StreamAgent[] = [
  { id: "orch", name: "Orchestrator", model: "Gemini 3.8 Pro" },
  { id: "research", name: "Researcher", model: "Gemini 3.8 Flash" },
  { id: "writer", name: "Writer", model: "DeepSeek V4" },
  { id: "coder", name: "Coder", model: "Claude Opus 5.5" },
];

const CANNED: Record<string, string> = {
  orch: "Got it – I'll pass that on and keep everyone on it.",
  research: "On it – I'll check that against the competitor pages.",
  writer: "Sure – I'll rework the copy and send it to Coder.",
  coder: "Done – switching it over and rebuilding the preview.",
};

const REVEAL_STEP = 1500;
const TYPING_MS = 700;
const REPLY_MS = 1400;
const BASE_COUNT = 4;
const LOOP_MS = (13 - 4) * REVEAL_STEP + 4500;

interface PageItem {
  label: string;
  detail?: string;
  icon?: IconKey;
}

interface PageMessage {
  id: string;
  from: string;
  to: string | string[];
  kind: StreamMessage["kind"];
  text: string;
  at?: number | string;
  replyTo?: string;
  typing?: boolean;
  attachments?: StreamAttachment[];
  details?: { facts?: { label: string; value: string }[]; items?: (string | PageItem)[] };
}

const MESSAGES: PageMessage[] = [
  {
    id: "m1",
    from: "you",
    to: "orch",
    kind: "ask",
    text: "Launch the new pricing page by Friday – per-seat plans, keep a free tier.",
    at: "14:02",
  },
  {
    id: "m2",
    from: "orch",
    to: "research",
    kind: "spawn",
    text: "Find out what Linear, Notion and Figma charge per seat, and what their free tiers allow.",
    at: "14:02",
    replyTo: "m1",
  },
  {
    id: "m3",
    from: "orch",
    to: "writer",
    kind: "spawn",
    text: "Draft the copy for Free, Pro and Team – short, one line per plan.",
    at: "14:02",
    replyTo: "m1",
  },
  {
    id: "m4",
    from: "research",
    to: "orch",
    kind: "share",
    text: "Linear $10, Notion $12, Figma $15 per seat. All three keep a free tier.",
    at: "14:04",
    replyTo: "m2",
    attachments: [SEARCH_CALLS, PRICING_TABLE],
    details: {
      facts: [
        { label: "Model", value: "Gemini 3.8 Flash" },
        { label: "Tokens", value: "41.2k" },
        { label: "Cost", value: "$0.02" },
        { label: "Took", value: "1m 48s" },
      ],
      items: [
        { label: "web_search", detail: "6 searches – per-seat pricing 2026", icon: "search" },
        { label: "notion.com/pricing", detail: "Plus $12 · Business $18 per seat", icon: "notion" },
        { label: "figma.com/pricing", detail: "Professional $15 per editor", icon: "figma" },
        { label: "linear.app/pricing", detail: "Basic $10 per user", icon: "globe" },
      ],
    },
  },
  {
    id: "m5",
    from: "writer",
    to: "research",
    kind: "ask",
    text: "Do any of them cap seats on the free tier? I'd like to say ours doesn't.",
    at: "14:04",
    replyTo: "m3",
  },
  {
    id: "m6",
    from: "research",
    to: "writer",
    kind: "reply",
    text: "None cap seats – Notion limits guests to 10, Linear caps issues at 250.",
    at: "14:05",
    replyTo: "m5",
  },
  {
    id: "m7",
    from: "writer",
    to: "orch",
    kind: "share",
    text: "Copy for the three plans is ready in Notion – Free says “no seat limit”.",
    at: "14:06",
    replyTo: "m3",
    attachments: [PLANS_COPY],
  },
  {
    id: "m8",
    from: "orch",
    to: "coder",
    kind: "spawn",
    text: "Build /pricing from the copy and the competitor table.",
    at: "14:06",
    replyTo: "m1",
  },
  {
    id: "m9",
    from: "orch",
    to: "coder",
    kind: "handoff",
    text: "Here's everything you need – copy, prices and the Figma frames.",
    at: "14:06",
    replyTo: "m8",
    attachments: [
      {
        label: "src/billing/",
        meta: "6 items",
        preview: "plans/\ncheckout/\nprices.ts\nseats.ts\nstripe.ts\nREADME.md",
      },
      PLANS_COPY,
      PRICING_TABLE,
      {
        label: "Pricing / Desktop",
        kind: "link",
        meta: "Figma",
        preview:
          "Pricing / Desktop – 1440 × 2200\nThree plan cards, the comparison table and the FAQ.\nLast edited by Writer at 14:05.",
      },
    ],
    details: {
      facts: [
        { label: "From", value: "Orchestrator" },
        { label: "To", value: "Coder" },
        { label: "Context", value: "18.4k tokens" },
      ],
      items: [
        { label: "Pricing / Desktop", detail: "Figma – 3 frames", icon: "figma" },
        { label: "plans-copy.md", detail: "Notion – Launch / Pricing copy", icon: "notion" },
        { label: "feat/pricing-page", detail: "GitHub – branch to build on", icon: "github" },
      ],
    },
  },
  {
    id: "m10",
    from: "coder",
    to: "writer",
    kind: "ask",
    text: "The Team line is two lines too long for its card – can you cut it?",
    at: "14:09",
    replyTo: "m9",
  },
  {
    id: "m11",
    from: "writer",
    to: "coder",
    kind: "reply",
    text: "“Everything, together – for teams of 3 and more.”",
    at: "14:09",
    replyTo: "m10",
  },
  {
    id: "m12",
    from: "coder",
    to: "you",
    kind: "question",
    text: "The brief says Team is $12, the table suggests $15. Which one do I ship? Both prices are ready in Stripe.",
    at: "14:11",
    replyTo: "m1",
    details: {
      facts: [
        { label: "Model", value: "Claude Opus 5.5" },
        { label: "Waiting", value: "2m" },
        { label: "Holds", value: "Deploy" },
      ],
      items: [
        { label: "price_team_12", detail: "Stripe – $12 per seat, test mode", icon: "stripe" },
        { label: "price_team_15", detail: "Stripe – $15 per seat, test mode", icon: "stripe" },
      ],
    },
  },
  {
    id: "m13",
    from: "orch",
    to: "all",
    kind: "share",
    text: "The pricing page is up for review on the preview deploy.",
    at: "14:12",
    attachments: [
      {
        label: "PR #482",
        kind: "link",
        meta: "+214 −38",
        preview:
          "Pricing page with per-seat plans\n\n– Plans, prices and copy from plans-copy.md\n– Seat picker in checkout, priced through Stripe\n– Free tier without a seat limit\nPreview deploy ready for review.",
      },
    ],
  },
];

function settled(message: StreamMessage): StreamMessage {
  return { ...message, typing: false };
}

@Component({
  selector: "dz-page",
  imports: [CollaborationStream],
  template: `
    <div
      class="gallery-stack"
      (pointerdown)="freeze($event)"
      (pointercancel)="freeze($event)"
      (keydown)="freeze($event)"
    >
      <dz-collaboration-stream
        [agents]="agents"
        [messages]="all()"
        task="Launch the new pricing page"
        [live]="live()"
        [maxHeight]="500"
        [logos]="logos()"
        [onSend]="send"
      />
    </div>

    <ng-template #notionLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-crsc-ink, var(--ui-crs-ink, #000))"
      >
        <path
          d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
        />
      </svg>
    </ng-template>

    <ng-template #figmaLogo>
      <svg viewBox="0 0 38 57" aria-hidden="true">
        <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE" />
        <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83" />
        <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262" />
        <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E" />
        <path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z" fill="#A259FF" />
      </svg>
    </ng-template>

    <ng-template #githubLogo>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-crsc-ink, var(--ui-crs-ink, #181717))"
      >
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        />
      </svg>
    </ng-template>

    <ng-template #stripeLogo>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#635BFF" />
        <path
          fill="#fff"
          transform="translate(5 5) scale(0.5833)"
          d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
        />
      </svg>
    </ng-template>

    <ng-template #hubspotLogo>
      <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
        <path
          d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z"
        />
      </svg>
    </ng-template>

    <ng-template #searchIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style="color: #13b3a0">
        <circle cx="11" cy="11" r="6.5" stroke="currentColor" stroke-width="2.2" />
        <path d="M16 16L20 20" stroke="currentColor" stroke-linecap="round" stroke-width="2.2" />
      </svg>
    </ng-template>

    <ng-template #globeIcon>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" style="color: #4fb0fe">
        <circle cx="12" cy="12" r="8.5" stroke="currentColor" stroke-width="2" />
        <path
          d="M3.5 12H20.5M12 3.5C14.2 6 15.3 8.9 15.3 12C15.3 15.1 14.2 18 12 20.5C9.8 18 8.7 15.1 8.7 12C8.7 8.9 9.8 6 12 3.5Z"
          stroke="currentColor"
          stroke-linejoin="round"
          stroke-width="2"
        />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly agents = AGENTS;

  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private readonly destroyRef = inject(DestroyRef);

  private readonly notionLogo = viewChild<TemplateRef<unknown>>("notionLogo");
  private readonly figmaLogo = viewChild<TemplateRef<unknown>>("figmaLogo");
  private readonly githubLogo = viewChild<TemplateRef<unknown>>("githubLogo");
  private readonly stripeLogo = viewChild<TemplateRef<unknown>>("stripeLogo");
  private readonly hubspotLogo = viewChild<TemplateRef<unknown>>("hubspotLogo");
  private readonly searchIcon = viewChild<TemplateRef<unknown>>("searchIcon");
  private readonly globeIcon = viewChild<TemplateRef<unknown>>("globeIcon");

  protected readonly elapsed = signal(0);
  protected readonly sent = signal<StreamMessage[]>([]);
  private readonly stopped = signal(false);

  protected readonly count = computed(() => BASE_COUNT + Math.floor(this.elapsed() / REVEAL_STEP));

  private readonly messages = computed<StreamMessage[]>(() =>
    MESSAGES.map((message) => ({
      ...message,
      details: message.details
        ? {
            facts: message.details.facts,
            items: message.details.items?.map((item) =>
              typeof item === "string" ? item : { ...item, icon: this.icon(item.icon) },
            ),
          }
        : undefined,
    })),
  );

  protected readonly all = computed<StreamMessage[]>(() => {
    const base = this.messages();
    const total = this.count();
    const shown = base.slice(0, Math.min(total + 1, base.length));
    const typing =
      !this.stopped() && total < base.length && this.elapsed() % REVEAL_STEP < TYPING_MS;
    const rows = typing
      ? shown.map((message, index) =>
          index === shown.length - 1 ? { ...message, typing: true } : message,
        )
      : shown;
    return [...rows, ...this.sent()];
  });

  protected readonly live = computed(
    () => this.sent().length > 0 || this.count() < MESSAGES.length,
  );

  protected readonly logos = computed<Record<string, TemplateRef<unknown>>>(() => {
    const logos: Record<string, TemplateRef<unknown>> = {};
    const notion = this.notionLogo();
    const figma = this.figmaLogo();
    const github = this.githubLogo();
    const stripe = this.stripeLogo();
    const hubspot = this.hubspotLogo();
    if (notion) logos["Notion"] = notion;
    if (figma) logos["Figma"] = figma;
    if (stripe) logos["Stripe"] = stripe;
    if (hubspot) logos["HubSpot"] = hubspot;
    if (github) logos["GitHub"] = github;
    return logos;
  });

  constructor() {
    if (this.bare) return;
    let start = performance.now();
    const timer = setInterval(() => {
      let now = performance.now() - start;
      if (now >= LOOP_MS) {
        start = performance.now();
        now = 0;
      }
      this.elapsed.set(now);
    }, 100);
    this.destroyRef.onDestroy(() => clearInterval(timer));
  }

  protected freeze(event: Event): void {
    if (event.isTrusted) this.stopped.set(true);
  }

  protected readonly send = (input: StreamSend): void => {
    const serial = this.sent().length + 1;
    const clock = new Date().toTimeString().slice(0, 5);
    const reply = input.to[0] === "all" ? "orch" : input.to[0]!;
    const you: StreamMessage = {
      id: `you-${serial}`,
      from: "you",
      to: input.to,
      kind: "reply",
      text: input.text,
      at: clock,
      replyTo: input.replyTo,
    };
    const back: StreamMessage = {
      id: `re-${serial}`,
      from: reply,
      to: "you",
      kind: "reply",
      text: CANNED[reply] ?? "On it.",
      at: clock,
      replyTo: `you-${this.count()}`,
      typing: true,
    };
    this.sent.update((list) => [...list, you, back]);
    window.setTimeout(() => {
      this.sent.update((list) =>
        list.map((message) => (message.id === back.id ? settled(message) : message)),
      );
    }, REPLY_MS);
  };

  private icon(key: IconKey | undefined): TemplateRef<unknown> | undefined {
    switch (key) {
      case "search":
        return this.searchIcon();
      case "notion":
        return this.notionLogo();
      case "figma":
        return this.figmaLogo();
      case "globe":
        return this.globeIcon();
      case "github":
        return this.githubLogo();
      case "stripe":
        return this.stripeLogo();
      default:
        return undefined;
    }
  }
}
