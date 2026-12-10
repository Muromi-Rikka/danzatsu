import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { PermissionRequest } from "@danzatsu/agent-ui-blocks-angular/permission-request";
import type {
  PermissionAgent,
  PermissionDecision,
  PermissionPreview,
  PermissionRisk,
  PermissionScope,
} from "@danzatsu/agent-ui-blocks-angular/permission-request";
import { ModelMark } from "@danzatsu/agent-ui-blocks-angular/marks";
import "../../../packages/site/src/pages/permission-request.css";

interface DemoRequest {
  agent: PermissionAgent;
  action: string;
  target: string;
  toolIcon: TemplateRef<unknown>;
  risk: PermissionRisk;
  reason: string;
  previewTitle: string;
  preview: PermissionPreview[];
  play: { scope: PermissionScope; allow: boolean };
}

interface Run {
  id: number;
  req: number;
  scope: PermissionScope;
  decision: PermissionDecision | null;
}

const TICK = 100;
const SPEED = 600;
const HOUR = 3_600_000;

@Component({
  selector: "dz-page",
  imports: [PermissionRequest, ModelMark],
  template: `
    <div class="pr-demo" (pointerdown)="stop($event)" (keydown)="stop($event)">
      @for (run of runs(); track run.id) {
        @if (requests()[run.req]; as request) {
          <div class="pr-demo__run" [attr.data-past]="run === current() ? null : ''">
            <dz-permission-request
              [agent]="request.agent"
              [action]="request.action"
              [target]="request.target"
              [toolIcon]="request.toolIcon"
              [risk]="request.risk"
              [reason]="request.reason"
              [previewTitle]="request.previewTitle"
              [preview]="request.preview"
              [scope]="run.scope"
              (onScopeChange)="scopeRun(run.id, $event)"
              [decision]="run.decision"
              (onDecisionChange)="decisionRun(run.id, $event)"
              [now]="shown()"
            />
          </div>
        }
      }
    </div>

    <ng-template #openaiMark><dz-model-mark vendor="openai" /></ng-template>
    <ng-template #deepseekMark><dz-model-mark vendor="deepseek" /></ng-template>
    <ng-template #opsAvatar>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <defs>
          <linearGradient
            id="dz-prc-ops"
            x1="0"
            y1="24"
            x2="24"
            y2="0"
            gradientUnits="userSpaceOnUse"
          >
            <stop stop-color="#1C7DFF"></stop>
            <stop offset="0.52" stop-color="#1C69FF"></stop>
            <stop offset="1" stop-color="#B04DFF"></stop>
          </linearGradient>
        </defs>
        <path
          fill="url(#dz-prc-ops)"
          d="M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81"
        ></path>
      </svg>
    </ng-template>
    <ng-template #github>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-prc-strong, var(--ui-pr-ink, #181717))"
      >
        <path
          d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"
        ></path>
      </svg>
    </ng-template>
    <ng-template #rocket>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M12.9998 17L11.9998 21L9.99977 19L6.99977 17L4.99977 15L2.99977 12L6.99977 11M14.9998 6.50009C16.9998 4.50009 18.9998 3.00009 20.9998 3.00009C20.9998 5.00009 19.4998 7.00009 17.4998 9.00009C16.4998 10.0001 14.5998 12.4001 12.9998 13.0001L11.4998 13.5001L10.4998 12.5001L10.9998 11.0001C11.5998 9.40009 13.9998 7.50009 14.9998 6.50009Z"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        ></path>
      </svg>
    </ng-template>
    <ng-template #gmail>
      <svg viewBox="0 0 56.4108 44.8722" fill="none" aria-hidden="true">
        <path
          d="M12.1796 5.76727H0V41.0239C0 43.148 1.72213 44.8701 3.84618 44.8701H10.2565C10.509 44.8701 10.7591 44.8204 10.9924 44.7237C11.2257 44.6271 11.4377 44.4854 11.6163 44.3069C11.7949 44.1283 11.9365 43.9163 12.0332 43.683C12.1298 43.4497 12.1796 43.1996 12.1796 42.947V5.76727Z"
          fill="#FC413D"
        ></path>
        <path
          d="M10.0085 1.42778C7.43377 -0.736342 3.5924 -0.403647 1.42828 2.17105C-0.735843 4.74543 -0.403148 8.58681 2.17155 10.7512L26.5557 31.2479C27.0178 31.6362 27.602 31.8492 28.2056 31.8492C28.8091 31.8492 29.3934 31.6362 29.8554 31.2479L54.2396 10.7509C56.814 8.58681 57.1467 4.74543 54.9825 2.17073C52.8184 -0.403648 48.977 -0.736342 46.4027 1.42778L28.2054 16.724L10.0085 1.42778Z"
          fill="#FEC700"
        ></path>
        <path
          d="M44.2255 5.76727H56.4051V41.0239C56.4051 43.148 54.683 44.8701 52.5589 44.8701H46.1486C45.8961 44.8701 45.646 44.8204 45.4127 44.7237C45.1794 44.6271 44.9674 44.4854 44.7888 44.3069C44.6102 44.1283 44.4686 43.9163 44.3719 43.683C44.2753 43.4497 44.2255 43.1996 44.2255 42.947V5.76727Z"
          fill="#0EBC5F"
        ></path>
      </svg>
    </ng-template>
    <ng-template #stripe>
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <rect width="24" height="24" rx="6" fill="#635BFF"></rect>
        <path
          fill="#fff"
          transform="translate(5 5) scale(0.5833)"
          d="M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z"
        ></path>
      </svg>
    </ng-template>
    <ng-template #mail>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M17 8.5C17 5.73858 14.7614 3.5 12 3.5C9.23858 3.5 7 5.73858 7 8.5C7 11.2614 9.23858 13.5 12 13.5C14.7614 13.5 17 11.2614 17 8.5Z"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        ></path>
        <path
          d="M19 20.5C19 16.634 15.866 13.5 12 13.5C8.13401 13.5 5 16.634 5 20.5"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        ></path>
      </svg>
    </ng-template>
    <ng-template #refund>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M4 18.6458V8.05426C4 5.20025 4 3.77325 4.87868 2.88663C5.75736 2 7.17157 2 10 2H14C16.8284 2 18.2426 2 19.1213 2.88663C20 3.77325 20 5.20025 20 8.05426V18.6458C20 20.1575 20 20.9133 19.538 21.2108C18.7831 21.6971 17.6161 20.6774 17.0291 20.3073C16.5441 20.0014 16.3017 19.8485 16.0325 19.8397C15.7417 19.8301 15.4949 19.9768 14.9709 20.3073L13.06 21.5124C12.5445 21.8374 12.2868 22 12 22C11.7132 22 11.4555 21.8374 10.94 21.5124L9.02913 20.3073C8.54415 20.0014 8.30166 19.8485 8.03253 19.8397C7.74172 19.8301 7.49493 19.9768 6.97087 20.3073C6.38395 20.6774 5.21687 21.6971 4.46195 21.2108C4 20.9133 4 20.1575 4 18.6458Z"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        ></path>
        <path
          d="M16 6L8 6M10 10H8M14.5 14H8"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        ></path>
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly destroyRef = inject(DestroyRef);
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  private readonly base = Date.now();
  protected readonly stopped = signal(this.bare);
  protected readonly runs = signal<Run[]>([{ id: 0, req: 0, scope: "once", decision: null }]);
  protected readonly shown = signal(this.base);
  private clock = { real: this.base, shown: this.base };

  private readonly openaiMark = viewChild<TemplateRef<unknown>>("openaiMark");
  private readonly deepseekMark = viewChild<TemplateRef<unknown>>("deepseekMark");
  private readonly opsAvatar = viewChild<TemplateRef<unknown>>("opsAvatar");
  private readonly github = viewChild<TemplateRef<unknown>>("github");
  private readonly rocket = viewChild<TemplateRef<unknown>>("rocket");
  private readonly gmail = viewChild<TemplateRef<unknown>>("gmail");
  private readonly stripe = viewChild<TemplateRef<unknown>>("stripe");
  private readonly mail = viewChild<TemplateRef<unknown>>("mail");
  private readonly refund = viewChild<TemplateRef<unknown>>("refund");

  protected readonly current = computed(() => {
    const list = this.runs();
    return list[list.length - 1];
  });
  protected readonly currentId = computed(() => this.current()?.id);
  protected readonly currentReq = computed(() => this.current()?.req ?? 0);
  protected readonly timed = computed(() =>
    this.runs().some(
      (run) =>
        run.decision?.allow === true &&
        run.decision.scope === "timed" &&
        typeof run.decision.until === "number" &&
        run.decision.until > this.shown(),
    ),
  );

  protected readonly recipients = computed<PermissionPreview[]>(() => {
    const icon = this.mail();
    return Array.from({ length: 37 }, (_, index) => ({
      id: `r${index}`,
      label: `customer${index + 4}@example.com`,
      icon,
    }));
  });

  protected readonly requests = computed<DemoRequest[]>(() => {
    const mail = this.mail();
    return [
      {
        agent: { name: "Coder", model: "GPT-6 Sol", avatar: this.openaiMark() },
        action: "push to main",
        target: "acme/web",
        toolIcon: this.github()!,
        risk: "risky",
        reason: "The fix for the flaky checkout test passed review and all 214 checks.",
        previewTitle: "What will happen",
        preview: [
          { id: "a", label: "src/checkout/cart.ts", meta: "+12 −4" },
          { id: "b", label: "tests/checkout.spec.ts", meta: "+31 −2" },
          { id: "c", label: "Deploys to production after the merge", icon: this.rocket() },
        ],
        play: { scope: "timed", allow: true },
      },
      {
        agent: { name: "Sales agent", model: "DeepSeek V4", avatar: this.deepseekMark() },
        action: "send 40 emails",
        target: "Gmail · to customers",
        toolIcon: this.gmail()!,
        risk: "risky",
        reason: "Follow-ups for everyone who started a trial last week and hasn't logged in since.",
        previewTitle: "Recipients",
        preview: [
          { id: "a", label: "anna.berg@northwind.com", meta: "Trial ends Fri", icon: mail },
          { id: "b", label: "j.chen@lumen.io", meta: "Trial ends Sat", icon: mail },
          { id: "c", label: "maria@acme-retail.co", meta: "Trial ends Sat", icon: mail },
          ...this.recipients(),
        ],
        play: { scope: "once", allow: false },
      },
      {
        agent: { name: "Ops agent", model: "Gemini 3.8 Flash", avatar: this.opsAvatar() },
        action: "refund $240",
        target: "Stripe · live mode",
        toolIcon: this.stripe()!,
        risk: "destructive",
        reason: "Two orders were charged twice after the checkout outage this morning.",
        previewTitle: "Refunds",
        preview: [
          { id: "a", label: "Order #4821 · Lena Fischer", meta: "$120.00", icon: this.refund() },
          { id: "b", label: "Order #4822 · Tom Okafor", meta: "$120.00", icon: this.refund() },
        ],
        play: { scope: "once", allow: true },
      },
    ];
  });

  constructor() {
    const interval = setInterval(() => {
      if (this.bare || this.stopped()) return;
      const real = Date.now();
      this.clock = {
        real,
        shown: this.clock.shown + (real - this.clock.real) * (this.timed() ? SPEED : 1),
      };
      this.shown.set(this.clock.shown);
    }, TICK);
    this.destroyRef.onDestroy(() => clearInterval(interval));

    effect((onCleanup) => {
      if (this.bare || this.stopped()) return;
      const runId = this.currentId();
      const req = this.currentReq();
      if (runId === undefined) return;
      const play = this.requests()[req]?.play ?? { scope: "once" as const, allow: false };
      const timers: number[] = [];
      const update = (patch: Partial<Run>) => {
        this.runs.update((previous) =>
          previous.map((run) => (run.id === runId ? { ...run, ...patch } : run)),
        );
      };
      if (play.scope !== "once") {
        timers.push(window.setTimeout(() => update({ scope: play.scope }), 1500));
      }
      timers.push(
        window.setTimeout(() => {
          const at = this.clock.shown;
          update({
            decision: {
              allow: play.allow,
              scope: play.scope,
              at,
              until: play.scope === "timed" ? at + HOUR : undefined,
            },
          });
        }, 2900),
      );
      timers.push(
        window.setTimeout(() => {
          const next = (req + 1) % this.requests().length;
          if (next === 0) {
            const now = Date.now();
            this.clock = { real: now, shown: now };
            this.shown.set(now);
          }
          this.runs.update((previous) => [
            ...(next === 0 ? [] : previous.slice(-1)),
            { id: runId + 1, req: next, scope: "once", decision: null },
          ]);
        }, 4700),
      );
      onCleanup(() => {
        for (const timer of timers) window.clearTimeout(timer);
      });
    });
  }

  protected scopeRun(id: number, scope: PermissionScope): void {
    this.runs.update((previous) =>
      previous.map((run) => (run.id === id ? { ...run, scope } : run)),
    );
  }

  protected decisionRun(id: number, decision: PermissionDecision | null): void {
    this.runs.update((previous) =>
      previous.map((run) => (run.id === id ? { ...run, decision } : run)),
    );
  }

  protected stop(event: Event): void {
    if (!event.isTrusted) return;
    this.stopped.set(true);
  }
}
