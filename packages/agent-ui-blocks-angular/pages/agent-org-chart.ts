import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  TemplateRef,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { AgentOrgChart } from "@danzatsu/agent-ui-blocks-angular/agent-org-chart";
import type {
  OrgEscalation,
  OrgNode,
  OrgStatus,
} from "@danzatsu/agent-ui-blocks-angular/agent-org-chart";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";

const avatar = (fill: string): string =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 30 30'%3E%3Crect width='30' height='30' fill='%23${fill}'/%3E%3Ccircle cx='15' cy='11.5' r='5.2' fill='%236b5b4d'/%3E%3Cpath d='M4.5 30c0-6.6 4.7-10.4 10.5-10.4S25.5 23.4 25.5 30z' fill='%236b5b4d'/%3E%3C/svg%3E`;

type Statuses = Record<string, OrgStatus>;

const START: Statuses = {
  triage: "working",
  refunds: "working",
  review: "working",
  tests: "working",
  docs: "idle",
};

interface Beat {
  wait: number;
  status?: Statuses;
  add?: { id: string; from: string; label: string };
  drop?: string;
  reset?: boolean;
}

const BEATS: Beat[] = [
  { wait: 1600, add: { id: "e1", from: "refunds", label: "Refund €640 for order #48213?" } },
  { wait: 3400, status: { docs: "working" } },
  { wait: 2800, add: { id: "e2", from: "tests", label: "One flaky test – rerun or skip?" } },
  { wait: 4200, drop: "e1" },
  { wait: 3200, drop: "e2", status: { docs: "idle", triage: "idle" } },
  { wait: 3400, reset: true },
];

@Component({
  selector: "dz-page",
  imports: [AgentOrgChart, ModelMark],
  template: `
    <div (pointerdown)="stop($event)" (keydown)="stop($event)">
      <dz-agent-org-chart
        title="Operations"
        [nodes]="nodes()"
        [escalations]="escalations()"
        (onApprove)="resolve($event)"
        (onReply)="resolve($event)"
      />
    </div>
    <ng-template #mistral><dz-model-mark vendor="mistral" /></ng-template>
    <ng-template #kimi><dz-model-mark vendor="kimi" /></ng-template>
    <ng-template #openai><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #gemini><dz-model-mark vendor="gemini" /></ng-template>
    <ng-template #linear>
      <svg viewBox="0 0 24 24" fill="#5E6AD2" aria-hidden="true">
        <path
          d="M2.886 4.18A11.982 11.982 0 0 1 11.99 0C18.624 0 24 5.376 24 12.009c0 3.64-1.62 6.903-4.18 9.105L2.887 4.18ZM1.817 5.626l16.556 16.556c-.524.33-1.075.62-1.65.866L.951 7.277c.247-.575.537-1.126.866-1.65ZM.322 9.163l14.515 14.515c-.71.172-1.443.282-2.195.322L0 11.358a12 12 0 0 1 .322-2.195Zm-.17 4.862 9.823 9.824a12.02 12.02 0 0 1-9.824-9.824Z"
        />
      </svg>
    </ng-template>
    <ng-template #slack>
      <svg viewBox="0 0 49.883 49.877" fill="none" aria-hidden="true">
        <g transform="translate(0 0)">
          <path
            d="M18.3549 10.4784C15.4713 10.4784 13.1157 8.12279 13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V10.4784H18.3549Z"
            fill="#36C5F0"
          />
          <path
            d="M18.3575 13.12C21.2411 13.12 23.5967 15.4756 23.5967 18.3592C23.5967 21.2428 21.2411 23.5984 18.3575 23.5984H5.2392C2.35561 23.5984 0 21.2428 0 18.3592C0 15.4756 2.35561 13.12 5.2392 13.12H18.3575Z"
            fill="#36C5F0"
          />
        </g>
        <g transform="translate(26.28 0)">
          <path
            d="M13.1244 18.3592C13.1244 15.4756 15.48 13.12 18.3636 13.12C21.2472 13.12 23.6028 15.4756 23.6028 18.3592C23.6028 21.2428 21.2472 23.5984 18.3636 23.5984H13.1244V18.3592Z"
            fill="#2EB67D"
          />
          <path
            d="M10.4785 18.3575C10.4785 21.2411 8.12286 23.5967 5.23927 23.5967C2.35568 23.5967 7.4362e-05 21.2411 7.4362e-05 18.3575V5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0C8.12286 0 10.4785 2.35561 10.4785 5.2392V18.3575Z"
            fill="#2EB67D"
          />
        </g>
        <g transform="translate(0 26.28)">
          <path
            d="M10.4784 5.2392C10.4784 8.12279 8.12279 10.4784 5.2392 10.4784C2.35561 10.4784 0 8.12279 0 5.2392C0 2.35561 2.35561 0 5.2392 0H10.4784V5.2392Z"
            fill="#E01E5A"
          />
          <path
            d="M13.1157 5.2392C13.1157 2.35561 15.4713 0 18.3549 0C21.2385 0 23.5941 2.35561 23.5941 5.2392V18.3575C23.5941 21.2411 21.2385 23.5967 18.3549 23.5967C15.4713 23.5967 13.1157 21.2411 13.1157 18.3575V5.2392Z"
            fill="#E01E5A"
          />
        </g>
        <g transform="translate(26.28 26.28)">
          <path
            d="M5.23927 13.1157C8.12286 13.1157 10.4785 15.4713 10.4785 18.3549C10.4785 21.2385 8.12286 23.5941 5.23927 23.5941C2.35568 23.5941 7.4362e-05 21.2385 7.4362e-05 18.3549V13.1157H5.23927Z"
            fill="#ECB22E"
          />
          <path
            d="M5.23927 10.4784C2.35568 10.4784 7.4362e-05 8.12279 7.4362e-05 5.2392C7.4362e-05 2.35561 2.35568 0 5.23927 0H18.3576C21.2412 0 23.5968 2.35561 23.5968 5.2392C23.5968 8.12279 21.2412 10.4784 18.3576 10.4784H5.23927Z"
            fill="#ECB22E"
          />
        </g>
      </svg>
    </ng-template>
    <ng-template #notion>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
        />
      </svg>
    </ng-template>
    <ng-template #stripe>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#635BFF" />
        <path
          fill="#fff"
          transform="translate(5 5) scale(0.5833)"
          d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
        />
      </svg>
    </ng-template>
    <ng-template #github>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        />
      </svg>
    </ng-template>
    <ng-template #vercel>
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 3.5 22 20.5H2z" />
      </svg>
    </ng-template>
    <ng-template #figma>
      <svg viewBox="0 0 38 57" aria-hidden="true">
        <path d="M19 28.5a9.5 9.5 0 1 1 19 0 9.5 9.5 0 0 1-19 0Z" fill="#1ABCFE" />
        <path d="M0 47.5A9.5 9.5 0 0 1 9.5 38H19v9.5a9.5 9.5 0 1 1-19 0Z" fill="#0ACF83" />
        <path d="M19 0v19h9.5a9.5 9.5 0 1 0 0-19H19Z" fill="#FF7262" />
        <path d="M0 9.5A9.5 9.5 0 0 0 9.5 19H19V0H9.5A9.5 9.5 0 0 0 0 9.5Z" fill="#F24E1E" />
        <path d="M0 28.5A9.5 9.5 0 0 0 9.5 38H19V19H9.5A9.5 9.5 0 0 0 0 28.5Z" fill="#A259FF" />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  readonly mistral = viewChild<TemplateRef<void>>("mistral");
  readonly kimi = viewChild<TemplateRef<void>>("kimi");
  readonly openai = viewChild<TemplateRef<void>>("openai");
  readonly gemini = viewChild<TemplateRef<void>>("gemini");
  readonly linear = viewChild<TemplateRef<void>>("linear");
  readonly slack = viewChild<TemplateRef<void>>("slack");
  readonly notion = viewChild<TemplateRef<void>>("notion");
  readonly stripe = viewChild<TemplateRef<void>>("stripe");
  readonly github = viewChild<TemplateRef<void>>("github");
  readonly vercel = viewChild<TemplateRef<void>>("vercel");
  readonly figma = viewChild<TemplateRef<void>>("figma");

  readonly statuses = signal<Statuses>(START);
  readonly escalations = signal<OrgEscalation[]>([]);
  readonly frozen = signal(false);

  private readonly destroyRef = inject(DestroyRef);
  private readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private readonly beat = signal(0);

  readonly nodes = computed<OrgNode[]>(() => {
    const mistral = this.mistral() ?? null;
    const kimi = this.kimi() ?? null;
    const openai = this.openai() ?? null;
    const gemini = this.gemini() ?? null;
    const linear = this.linear() ?? null;
    const slack = this.slack() ?? null;
    const notion = this.notion() ?? null;
    const stripe = this.stripe() ?? null;
    const github = this.github() ?? null;
    const vercel = this.vercel() ?? null;
    const figma = this.figma() ?? null;
    const base: OrgNode[] = [
      {
        id: "lena",
        kind: "person",
        name: "Lena Hoffmann",
        role: "Operations lead",
        avatar: avatar("E8DCCB"),
      },
      {
        id: "noah",
        kind: "person",
        name: "Noah Bennett",
        role: "Support lead",
        avatar: avatar("CBD9E8"),
        parent: "lena",
      },
      {
        id: "triage",
        kind: "agent",
        name: "Triage",
        model: "Mistral Small 3.2",
        logo: mistral,
        parent: "noah",
        task: "Sorting 38 new tickets by urgency",
        tools: [
          { name: "Linear", logo: linear },
          { name: "Slack", logo: slack },
          { name: "Notion", logo: notion },
        ],
      },
      {
        id: "refunds",
        kind: "agent",
        name: "Refunds",
        model: "Kimi K2.5",
        logo: kimi,
        parent: "noah",
        task: "Order #48213 – charged twice",
        tools: [
          { name: "Stripe", logo: stripe },
          { name: "Slack", logo: slack },
        ],
      },
      {
        id: "mara",
        kind: "person",
        name: "Mara Lindqvist",
        role: "Engineering lead",
        avatar: avatar("E3CBD9"),
        parent: "lena",
      },
      {
        id: "review",
        kind: "agent",
        name: "Code review",
        model: "GPT-5",
        logo: openai,
        parent: "mara",
        task: "Reviewing PR #482 – checkout rounding",
        tools: [
          { name: "GitHub", logo: github },
          { name: "Linear", logo: linear },
          { name: "Vercel", logo: vercel },
          { name: "Slack", logo: slack },
        ],
      },
      {
        id: "tests",
        kind: "agent",
        name: "Test runner",
        model: "Gemini 3.8 Pro",
        logo: gemini,
        parent: "review",
        task: "Running 214 tests on PR #482",
        tools: [
          { name: "GitHub Actions", logo: github },
          { name: "Vercel preview", logo: vercel },
        ],
      },
      {
        id: "docs",
        kind: "agent",
        name: "Docs writer",
        model: "Kimi K2.5",
        logo: kimi,
        parent: "review",
        task: "Changelog for v2.4",
        tools: [
          { name: "Notion", logo: notion },
          { name: "Figma", logo: figma },
          { name: "GitHub", logo: github },
        ],
      },
    ];
    return base.map((node) =>
      node.kind === "agent" ? { ...node, status: this.statuses()[node.id] ?? "idle" } : node,
    );
  });

  constructor() {
    effect((onCleanup) => {
      if (this.bare || this.frozen()) return;
      const current = BEATS[this.beat() % BEATS.length]!;
      const timer = window.setTimeout(() => {
        this.beat.update((value) => (value + 1) % BEATS.length);
        if (current.reset) {
          this.statuses.set(START);
          this.escalations.set([]);
          return;
        }
        if (current.status)
          this.statuses.update((previous) => ({ ...previous, ...current.status }));
        if (current.add) {
          const addition = current.add;
          this.escalations.update((list) => [
            ...list,
            { ...addition, id: `${addition.id}-${Date.now()}` },
          ]);
        }
        if (current.drop) {
          const prefix = `${current.drop}-`;
          this.escalations.update((list) => list.filter((item) => !item.id.startsWith(prefix)));
        }
      }, current.wait);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  resolve(escalation: OrgEscalation): void {
    this.escalations.update((list) => list.filter((item) => item.id !== escalation.id));
    this.statuses.update((state) => ({ ...state, [escalation.from]: "working" }));
  }

  // Only a real person freezes the storyboard: synthetic pointer/key events fire during load.
  stop(event: Event): void {
    if (event.isTrusted) this.frozen.set(true);
  }
}
