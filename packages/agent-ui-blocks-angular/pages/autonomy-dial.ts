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
import { AutonomyDial } from "@danzatsu/agent-ui-blocks-angular/autonomy-dial";
import type { AgentAction, AutonomyLevel } from "@danzatsu/agent-ui-blocks-angular/autonomy-dial";

const SEQUENCE: { level: AutonomyLevel; pinned: string[] }[] = [
  { level: 1, pinned: ["spend"] },
  { level: 2, pinned: ["spend"] },
  { level: 2, pinned: ["spend", "delete"] },
  { level: 0, pinned: ["spend", "delete"] },
  { level: 1, pinned: ["spend"] },
];

const BEAT_MS = 2400;
const FIRST_MS = 2000;

@Component({
  selector: "dz-page",
  imports: [AutonomyDial],
  template: `
    <div class="ad-demo" (pointerdown)="stop($event)" (keydown)="stop($event)">
      <dz-autonomy-dial
        title="Sales agent"
        [actions]="actions()"
        [level]="view().level"
        (onLevelChange)="setLevel($event)"
        [pinned]="view().pinned"
        (onPinnedChange)="setPinned($event)"
      />
    </div>

    <ng-template #notion>
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
        style="color: var(--ui-adlc-strong, var(--ui-adl-ink, #000))"
      >
        <path
          d="M4.459 4.208c.746.606 1.026.56 2.428.466l13.215-.793c.28 0 .047-.28-.046-.326L17.86 1.968c-.42-.326-.981-.7-2.055-.607L3.01 2.295c-.466.046-.56.28-.374.466zm.793 3.08v13.904c0 .747.373 1.027 1.214.98l14.523-.84c.841-.046.935-.56.935-1.167V6.354c0-.606-.233-.933-.748-.887l-15.177.887c-.56.047-.747.327-.747.933zm14.337.745c.093.42 0 .84-.42.888l-.7.14v10.264c-.608.327-1.168.514-1.635.514-.748 0-.935-.234-1.495-.933l-4.577-7.186v6.952L12.21 19s0 .84-1.168.84l-3.222.186c-.093-.186 0-.653.327-.746l.84-.233V9.854L7.822 9.76c-.094-.42.14-1.026.793-1.073l3.456-.233 4.764 7.279v-6.44l-1.215-.139c-.093-.514.28-.887.747-.933zM1.936 1.035l13.31-.98c1.634-.14 2.055-.047 3.082.7l4.249 2.986c.7.513.934.653.934 1.213v16.378c0 1.026-.373 1.634-1.68 1.726l-15.458.934c-.98.047-1.448-.093-1.962-.747l-3.129-4.06c-.56-.747-.793-1.306-.793-1.96V2.667c0-.839.374-1.54 1.447-1.632z"
        />
      </svg>
    </ng-template>

    <ng-template #driveDraft>
      <svg viewBox="0 0 56.4108 44.8722" fill="none" aria-hidden="true">
        <path
          d="M44.2255 5.76727H56.4051V41.0239C56.4051 43.148 54.683 44.8701 52.5589 44.8701H46.1486C45.8961 44.8701 45.646 44.8204 45.4127 44.7237C45.1794 44.6271 44.9674 44.4854 44.7888 44.3069C44.6102 44.1283 44.4686 43.9163 44.3719 43.683C44.2753 43.4497 44.2255 43.1996 44.2255 42.947V5.76727Z"
          fill="url(#adlc-page-drive-a-0)"
        />
        <path
          d="M12.1796 5.76727H0V41.0239C0 43.148 1.72213 44.8701 3.84618 44.8701H10.2565C10.509 44.8701 10.7591 44.8204 10.9924 44.7237C11.2257 44.6271 11.4377 44.4854 11.6163 44.3069C11.7949 44.1283 11.9365 43.9163 12.0332 43.683C12.1298 43.4497 12.1796 43.1996 12.1796 42.947V5.76727Z"
          fill="#FC413D"
        />
        <path
          d="M10.0085 1.42778C7.43377 -0.736342 3.5924 -0.403647 1.42828 2.17105C-0.735843 4.74543 -0.403148 8.58681 2.17155 10.7512L26.5557 31.2479C27.0178 31.6362 27.602 31.8492 28.2056 31.8492C28.8091 31.8492 29.3934 31.6362 29.8554 31.2479L54.2396 10.7509C56.814 8.58681 57.1467 4.74543 54.9825 2.17073C52.8184 -0.403648 48.977 -0.736342 46.4027 1.42778L28.2054 16.724L10.0085 1.42778Z"
          fill="url(#adlc-page-drive-a-1)"
        />
        <defs>
          <linearGradient
            id="adlc-page-drive-a-0"
            x1="50.3153"
            y1="5.76727"
            x2="50.3153"
            y2="44.8701"
            gradientUnits="userSpaceOnUse"
          >
            <stop stop-color="#60D673" />
            <stop offset="0.17" stop-color="#42C868" />
            <stop offset="0.39" stop-color="#0EBC5F" />
            <stop offset="0.62" stop-color="#00A9BB" />
            <stop offset="0.86" stop-color="#3C90FF" />
            <stop offset="1" stop-color="#3186FF" />
          </linearGradient>
          <linearGradient
            id="adlc-page-drive-a-1"
            x1="6.04194e-05"
            y1="6.45153"
            x2="56.4107"
            y2="6.45153"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0.08" stop-color="#FF63A0" />
            <stop offset="0.3" stop-color="#FC413D" />
            <stop offset="0.5" stop-color="#FC413D" />
            <stop offset="0.65" stop-color="#FC413D" />
            <stop offset="0.72" stop-color="#FC5C30" />
            <stop offset="0.86" stop-color="#FEB10C" />
            <stop offset="0.91" stop-color="#FEC700" />
            <stop offset="0.96" stop-color="#FFDB0F" />
          </linearGradient>
        </defs>
      </svg>
    </ng-template>

    <ng-template #driveSend>
      <svg viewBox="0 0 56.4108 44.8722" fill="none" aria-hidden="true">
        <path
          d="M44.2255 5.76727H56.4051V41.0239C56.4051 43.148 54.683 44.8701 52.5589 44.8701H46.1486C45.8961 44.8701 45.646 44.8204 45.4127 44.7237C45.1794 44.6271 44.9674 44.4854 44.7888 44.3069C44.6102 44.1283 44.4686 43.9163 44.3719 43.683C44.2753 43.4497 44.2255 43.1996 44.2255 42.947V5.76727Z"
          fill="url(#adlc-page-drive-b-0)"
        />
        <path
          d="M12.1796 5.76727H0V41.0239C0 43.148 1.72213 44.8701 3.84618 44.8701H10.2565C10.509 44.8701 10.7591 44.8204 10.9924 44.7237C11.2257 44.6271 11.4377 44.4854 11.6163 44.3069C11.7949 44.1283 11.9365 43.9163 12.0332 43.683C12.1298 43.4497 12.1796 43.1996 12.1796 42.947V5.76727Z"
          fill="#FC413D"
        />
        <path
          d="M10.0085 1.42778C7.43377 -0.736342 3.5924 -0.403647 1.42828 2.17105C-0.735843 4.74543 -0.403148 8.58681 2.17155 10.7512L26.5557 31.2479C27.0178 31.6362 27.602 31.8492 28.2056 31.8492C28.8091 31.8492 29.3934 31.6362 29.8554 31.2479L54.2396 10.7509C56.814 8.58681 57.1467 4.74543 54.9825 2.17073C52.8184 -0.403648 48.977 -0.736342 46.4027 1.42778L28.2054 16.724L10.0085 1.42778Z"
          fill="url(#adlc-page-drive-b-1)"
        />
        <defs>
          <linearGradient
            id="adlc-page-drive-b-0"
            x1="50.3153"
            y1="5.76727"
            x2="50.3153"
            y2="44.8701"
            gradientUnits="userSpaceOnUse"
          >
            <stop stop-color="#60D673" />
            <stop offset="0.17" stop-color="#42C868" />
            <stop offset="0.39" stop-color="#0EBC5F" />
            <stop offset="0.62" stop-color="#00A9BB" />
            <stop offset="0.86" stop-color="#3C90FF" />
            <stop offset="1" stop-color="#3186FF" />
          </linearGradient>
          <linearGradient
            id="adlc-page-drive-b-1"
            x1="6.04194e-05"
            y1="6.45153"
            x2="56.4107"
            y2="6.45153"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0.08" stop-color="#FF63A0" />
            <stop offset="0.3" stop-color="#FC413D" />
            <stop offset="0.5" stop-color="#FC413D" />
            <stop offset="0.65" stop-color="#FC413D" />
            <stop offset="0.72" stop-color="#FC5C30" />
            <stop offset="0.86" stop-color="#FEB10C" />
            <stop offset="0.91" stop-color="#FEC700" />
            <stop offset="0.96" stop-color="#FFDB0F" />
          </linearGradient>
        </defs>
      </svg>
    </ng-template>

    <ng-template #gmail>
      <svg viewBox="0 0 24 24" fill="#FF7A59" aria-hidden="true">
        <path
          d="M18.164 7.93V5.084a2.198 2.198 0 001.267-1.978v-.067A2.2 2.2 0 0017.238.845h-.067a2.2 2.2 0 00-2.193 2.193v.067a2.196 2.196 0 001.252 1.973l.013.006v2.852a6.22 6.22 0 00-2.969 1.31l.012-.01-7.828-6.095A2.497 2.497 0 104.3 4.656l-.012.006 7.697 5.991a6.176 6.176 0 00-1.038 3.446c0 1.343.425 2.588 1.147 3.607l-.013-.02-2.342 2.343a1.968 1.968 0 00-.58-.095h-.002a2.033 2.033 0 102.033 2.033 1.978 1.978 0 00-.1-.595l.005.014 2.317-2.317a6.247 6.247 0 104.782-11.134l-.036-.005zm-.964 9.378a3.206 3.206 0 113.215-3.207v.002a3.206 3.206 0 01-3.207 3.207z"
        />
      </svg>
    </ng-template>

    <ng-template #s3>
      <svg viewBox="0 0 24 24" fill="#1FA463" aria-hidden="true">
        <path
          d="M12.01 1.485c-2.082 0-3.754.02-3.743.047.01.02 1.708 3.001 3.774 6.62l3.76 6.574h3.76c2.081 0 3.753-.02 3.742-.047-.005-.02-1.708-3.001-3.775-6.62l-3.76-6.574zm-4.76 1.73a789.828 789.861 0 0 0-3.63 6.319L0 15.868l1.89 3.298 1.885 3.297 3.62-6.335 3.618-6.33-1.88-3.287C8.1 4.704 7.255 3.22 7.25 3.214zm2.259 12.653-.203.348c-.114.198-.96 1.672-1.88 3.287a423.93 423.948 0 0 1-1.698 2.97c-.01.026 3.24.042 7.222.042h7.244l1.796-3.157c.992-1.734 1.85-3.23 1.906-3.323l.104-.167h-7.249z"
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
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly notion = viewChild.required<TemplateRef<unknown>>("notion");
  private readonly driveDraft = viewChild.required<TemplateRef<unknown>>("driveDraft");
  private readonly driveSend = viewChild.required<TemplateRef<unknown>>("driveSend");
  private readonly gmail = viewChild.required<TemplateRef<unknown>>("gmail");
  private readonly s3 = viewChild.required<TemplateRef<unknown>>("s3");
  private readonly stripe = viewChild.required<TemplateRef<unknown>>("stripe");

  protected readonly view = signal<{ level: AutonomyLevel; pinned: string[] }>({
    level: 1,
    pinned: ["spend"],
  });
  protected readonly actions = computed<AgentAction[]>(() => [
    { id: "read", label: "Read files and docs", risk: "safe", icon: this.notion() },
    { id: "draft", label: "Draft emails", risk: "safe", icon: this.driveDraft() },
    { id: "crm", label: "Update CRM records", risk: "risky", icon: this.gmail() },
    { id: "send", label: "Send emails", risk: "risky", icon: this.driveSend() },
    { id: "delete", label: "Delete files", risk: "destructive", icon: this.s3() },
    { id: "spend", label: "Spend money", risk: "destructive", icon: this.stripe() },
  ]);

  private readonly bare =
    typeof location !== "undefined" && new URLSearchParams(location.search).get("bare") === "1";
  private stopped = false;
  private timer: number | undefined;

  constructor() {
    if (this.bare) return;
    const tick = (step: number) => {
      if (this.stopped) return;
      const next = (step + 1) % SEQUENCE.length;
      const beat = SEQUENCE[next];
      if (!beat) return;
      this.view.set({ level: beat.level, pinned: [...beat.pinned] });
      this.timer = window.setTimeout(() => tick(next), BEAT_MS);
    };
    this.timer = window.setTimeout(() => tick(0), FIRST_MS);
    inject(DestroyRef).onDestroy(() => window.clearTimeout(this.timer));
  }

  protected setLevel(level: AutonomyLevel): void {
    this.view.update((current) => ({ ...current, level }));
  }

  protected setPinned(pinned: string[]): void {
    this.view.update((current) => ({ ...current, pinned }));
  }

  protected stop(event: Event): void {
    if (!event.isTrusted || this.stopped) return;
    this.stopped = true;
    window.clearTimeout(this.timer);
  }
}
