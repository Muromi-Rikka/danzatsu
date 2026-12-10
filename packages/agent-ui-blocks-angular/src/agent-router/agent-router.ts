import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-router/agent-router.css";

export type RouterStatus = "active" | "idle" | "waiting" | "done" | "failed" | "paused";
export type RouterRequestStatus = "new" | "routing" | "routed" | "escalated" | "done";
export type RouterChannel = "email" | "chat" | "ticket" | "call" | "slack";

export interface RouterTag {
  label: string;
  color?: string;
}

export interface RouterAgent {
  id: string;
  name: string;
  model?: string;
  status?: RouterStatus;
  activity?: string;
  load?: number;
  queue?: number;
  human?: boolean;
  color?: string;
  logo?: TemplateRef<unknown> | null;
}

export interface RouterRequest {
  id: string;
  title: string;
  from?: string;
  channel?: RouterChannel;
  icon?: TemplateRef<unknown> | null;
  preview?: string;
  status: RouterRequestStatus;
  to?: string;
  confidence?: number;
  scores?: Record<string, number>;
  reason?: string;
  working?: string;
  tags?: (string | RouterTag)[];
}

export interface AgentRouterProps {
  router: RouterAgent;
  agents: RouterAgent[];
  requests: RouterRequest[];
  layout?: "lanes" | "columns";
  modelLogo?: TemplateRef<unknown> | null;
  max?: number;
  onReroute?: (request: RouterRequest, agentId: string) => void;
  onSelect?: (request: RouterRequest) => void;
  title?: string;
  status?: RouterRequestStatus;
  channel?: RouterChannel;
  className?: string;
}

type CardKey = string;

interface Edge {
  key: string;
  d: string;
}

interface Geometry {
  width: number;
  height: number;
  edges: Edge[];
  dots: { x: number; y: number }[];
  human: { left: number; top: number } | null;
}

const WORD: Record<RouterStatus, string> = {
  active: "Active",
  idle: "Idle",
  waiting: "Waiting",
  done: "Done",
  failed: "Failed",
  paused: "Paused",
};

const REQUEST_WORD: Record<RouterRequestStatus, string> = {
  new: "New",
  routing: "Routing",
  routed: "Routed",
  escalated: "Needs a person",
  done: "Done",
};

const CHANNEL_WORD: Record<RouterChannel, string> = {
  email: "Email",
  chat: "Chat",
  ticket: "Ticket",
  call: "Call",
  slack: "Slack",
};

const MARK_COLORS = ["#0060e2", "#8a5cf6", "#14b3f0", "#f79009", "#e04cc4", "#5fc88a"];

function hashOf(text: string): number {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pixelsOf(id: string): boolean[] {
  const hash = hashOf(id);
  return Array.from({ length: 9 }, (_, index) => ((hash >>> (index * 3)) & 7) > 2);
}

function bend(x1: number, y1: number, x2: number, y2: number): string {
  const radius = 8;
  const midX = x1 + (x2 - x1) / 2;
  const dy = y2 - y1;
  if (Math.abs(dy) < 0.5) return `M ${x1} ${y1}H ${x2}`;
  const dir = dy > 0 ? 1 : -1;
  return `M ${x1} ${y1}H ${midX - radius}Q ${midX} ${y1} ${midX} ${y1 + dir * radius}V ${y2 - dir * radius}Q ${midX} ${y2} ${midX + radius} ${y2}H ${x2}`;
}

function nodeState(status: RouterRequestStatus): string {
  if (status === "routing") return "active";
  if (status === "escalated") return "waiting";
  if (status === "routed" || status === "done") return "done";
  return "idle";
}

function fromLine(request: RouterRequest): string {
  return [request.from, request.channel ? CHANNEL_WORD[request.channel] : null]
    .filter(Boolean)
    .join(" · ");
}

const HOST = ":where(:host) { display: contents; }";

/* oxlint-disable typescript/no-extraneous-class -- icon components are template-only */

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(emitter: unknown): boolean {
  if (typeof emitter !== "object" || emitter === null || !("listeners" in emitter)) return false;
  const listeners = emitter.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

@Component({
  selector: "dz-router-floor",
  styles: [":where(:host) { display: contents; border-radius: inherit; }"],
  template: `
    <span class="ui-artrc__got" [attr.data-side]="side()" aria-hidden="true">
      <span class="ui-artrc__floor">
        <span class="ui-artrc__floor-turn">
          <span class="ui-artrc__floor-rise">
            <span class="ui-artrc__gf ui-artrc__gf--color">
              <span class="ui-artrc__gf-bleed">
                <svg viewBox="0 0 2864.5 931.5" preserveAspectRatio="none" aria-hidden="true">
                  <ellipse cx="1432" cy="900" rx="1480" ry="600" fill="var(--ui-artrc-floor-1)" />
                  <ellipse cx="1432" cy="1010" rx="1080" ry="470" fill="var(--ui-artrc-floor-2)" />
                  <ellipse cx="1432" cy="1120" rx="680" ry="350" fill="var(--ui-artrc-floor-3)" />
                </svg>
              </span>
            </span>
            <span class="ui-artrc__gf ui-artrc__gf--light">
              <span class="ui-artrc__gf-bleed">
                <svg viewBox="0 0 2414 785" preserveAspectRatio="none" aria-hidden="true">
                  <ellipse
                    cx="1207"
                    cy="760"
                    rx="980"
                    ry="460"
                    fill="var(--ui-artrc-light)"
                    opacity="0.55"
                  />
                </svg>
              </span>
            </span>
          </span>
        </span>
      </span>
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterFloor {
  readonly side = input<"top" | "left">("top");
}

@Component({
  selector: "dz-router-arrow",
  styles: [HOST],
  template: `
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 5V10.5C5 12.433 6.567 14 8.5 14H19M19 14L15 10M19 14L15 18"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterArrow {}

@Component({
  selector: "dz-router-idle",
  styles: [HOST],
  template: `
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeDasharray="3.2 3.48"
        strokeLinecap="round"
        transform="rotate(-12 12 12)"
      />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterIdle {}

@Component({
  selector: "dz-router-spinner",
  styles: [HOST],
  template: `
    <svg
      class="ui-artrc__spin"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        strokeOpacity="0.25"
        strokeWidth="2.2"
      />
      <path
        d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.2"
      />
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterSpinner {}

@Component({
  selector: "dz-router-channel",
  styles: [HOST],
  template: `
    @switch (channel()) {
      @case ("chat") {
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M8.5 14.5H15.5M8.5 9.5H12"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
          />
          <path
            d="M14.1706 20.8905C18.3536 20.6125 21.6856 17.2332 21.9598 12.9909C22.0134 12.1607 22.0134 11.3009 21.9598 10.4707C21.6856 6.22838 18.3536 2.84913 14.1706 2.57107C12.7435 2.47621 11.2536 2.47641 9.8294 2.57107C5.64639 2.84913 2.31441 6.22838 2.04024 10.4707C1.98659 11.3009 1.98659 12.1607 2.04024 12.9909C2.1401 14.536 2.82343 15.9666 3.62791 17.1746C4.09501 18.0203 3.78674 19.0758 3.30021 19.9978C2.94941 20.6626 2.77401 20.995 2.91484 21.2351C3.05568 21.4752 3.37026 21.4829 3.99943 21.4982C5.24367 21.5285 6.08268 21.1757 6.74868 20.6846C7.1264 20.4061 7.31527 20.2668 7.44544 20.2508C7.5756 20.2348 7.83177 20.3403 8.34401 20.5513C8.8044 20.7409 9.33896 20.8579 9.8294 20.8905C11.2536 20.9852 12.7435 20.9854 14.1706 20.8905Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
          />
        </svg>
      }
      @case ("ticket") {
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M2.46433 9.34375C2.21579 9.34375 1.98899 9.14229 2.00041 8.87895C2.06733 7.33687 2.25481 6.33298 2.78008 5.53884C3.08228 5.08196 3.45765 4.68459 3.88923 4.36468C5.05575 3.5 6.70139 3.5 9.99266 3.5H14.0074C17.2986 3.5 18.9443 3.5 20.1108 4.36468C20.5424 4.68459 20.9177 5.08196 21.2199 5.53884C21.7452 6.33289 21.9327 7.33665 21.9996 8.87843C22.011 9.14208 21.7839 9.34375 21.5351 9.34375C20.1493 9.34375 19.0259 10.533 19.0259 12C19.0259 13.467 20.1493 14.6562 21.5351 14.6562C21.7839 14.6562 22.011 14.8579 21.9996 15.1216C21.9327 16.6634 21.7452 17.6671 21.2199 18.4612C20.9177 18.918 20.5424 19.3154 20.1108 19.6353C18.9443 20.5 17.2986 20.5 14.0074 20.5H9.99266C6.70139 20.5 5.05575 20.5 3.88923 19.6353C3.45765 19.3154 3.08228 18.918 2.78008 18.46C2.25481 17.6671 2.06733 16.6634 2.00041 15.1216C1.98899 14.8579 2.21579 14.6562 2.46433 14.6562C3.85013 14.6562 4.97408 13.467 4.97408 12C4.97408 10.533 3.85013 9.34375 2.46433 9.34375Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
          />
          <path
            d="M9 3.5L9 20.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
          />
        </svg>
      }
      @case ("call") {
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M7.2 3.5H5.4A1.9 1.9 0 0 0 3.5 5.6C3.5 13.6 10.4 20.5 18.4 20.5A1.9 1.9 0 0 0 20.3 18.6V16.8L15.8 15.2L14 17.4C11.4 16.1 7.9 12.6 6.6 10L8.8 8.2Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
          />
        </svg>
      }
      @case ("slack") {
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M9.5 3.5H6.5M9.5 3.5V13M9.5 3.5H12.5M3.5 9.5V6.5M3.5 9.5H13M3.5 9.5V12.5M20.5 9.5H11M20.5 9.5V6.5M20.5 9.5V12.5M14.5 20.5H11M14.5 20.5V11M14.5 20.5H17.5M9.5 14.5H13M9.5 14.5V17.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.6"
          />
        </svg>
      }
      @default {
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M2 6L8.91302 9.91697C11.4616 11.361 12.5384 11.361 15.087 9.91697L22 6"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
          />
          <path
            d="M2.01577 13.4756C2.08114 16.5412 2.11383 18.0739 3.24496 19.2094C4.37608 20.3448 5.95033 20.3843 9.09883 20.4634C11.0393 20.5122 12.9607 20.5122 14.9012 20.4634C18.0497 20.3843 19.6239 20.3448 20.755 19.2094C21.8862 18.0739 21.9189 16.5412 21.9842 13.4756C22.0053 12.4899 22.0053 11.5101 21.9842 10.5244C21.9189 7.45886 21.8862 5.92609 20.755 4.79066C19.6239 3.65523 18.0497 3.61568 14.9012 3.53657C12.9607 3.48781 11.0393 3.48781 9.09882 3.53656C5.95033 3.61566 4.37608 3.65521 3.24495 4.79065C2.11382 5.92608 2.08114 7.45885 2.01576 10.5244C1.99474 11.5101 1.99475 12.4899 2.01577 13.4756Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.6"
          />
        </svg>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterChannelIcon {
  readonly channel = input<RouterChannel>();
}

@Component({
  selector: "dz-router-pixel",
  styles: [HOST],
  template: `
    <span
      class="ui-artrc__mark"
      [attr.data-busy]="busy() ? '' : null"
      [attr.data-person]="person() ? '' : null"
    >
      @for (cell of cells(); track $index) {
        <i [attr.data-on]="cell.on ? '' : null" [attr.style]="cellStyle(cell.delay)"></i>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterPixel {
  readonly id = input.required<string>();
  readonly busy = input(false);
  readonly person = input(false);

  protected readonly cells = computed(() =>
    pixelsOf(this.id()).map((on, index) => ({
      on,
      delay: ((index % 3) + Math.floor(index / 3)) * 120,
    })),
  );

  protected cellStyle(delay: number): string {
    return cssText({ animationDelay: `${delay}ms` });
  }
}

@Component({
  selector: "dz-router-status",
  styles: [HOST],
  template: `
    <span
      class="ui-artrc__status"
      [attr.data-status]="status()"
      [attr.data-icon]="iconOnly() ? '' : null"
      [attr.title]="iconOnly() ? word() : null"
    >
      @if (iconOnly()) {
        @if (status() === "active") {
          <dz-router-spinner />
        } @else {
          <dz-router-idle />
        }
      } @else {
        {{ word() }}
      }
    </span>
  `,
  imports: [RouterSpinner, RouterIdle],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterStatusBadge {
  readonly status = input.required<RouterRequestStatus | RouterStatus>();
  readonly word = input.required<string>();
  readonly iconOnly = input(false);
}

function activate(event: KeyboardEvent, action: () => void): void {
  if (event.key !== "Enter" && event.key !== " ") return;
  event.preventDefault();
  event.stopPropagation();
  action();
}

@Component({
  selector: "dz-router-request",
  styles: [HOST],
  imports: [NgTemplateOutlet, RouterFloor, RouterChannelIcon, RouterStatusBadge],
  template: `
    <div
      class="ui-artrc__node"
      data-kind="request"
      [attr.data-status]="state()"
      [attr.data-rest]="rest() ? '' : null"
      [attr.data-open]="open() ? '' : null"
      [attr.aria-expanded]="open() ? 'true' : 'false'"
      aria-haspopup="dialog"
      [attr.tabindex]="active() ? 0 : -1"
      [attr.aria-label]="label()"
      [attr.style]="nodeStyle()"
      [attr.data-key]="cardKey()"
      (focus)="focused.emit(cardKey())"
      (click)="picked.emit()"
      (keydown)="activateCard($event)"
    >
      @if (lit()) {
        <dz-router-floor side="top" />
      }
      <div class="ui-artrc__top">
        <span class="ui-artrc__avatar" aria-hidden="true">
          @if (icon(); as mark) {
            <ng-container *ngTemplateOutlet="mark" />
          } @else {
            <dz-router-channel [channel]="request().channel" />
          }
        </span>
        <span class="ui-artrc__who">
          <span class="ui-artrc__name" dir="auto" [attr.title]="request().title">
            {{ request().title }}
          </span>
          @if (request().from) {
            <span class="ui-artrc__model" dir="auto" [attr.title]="request().from">
              {{ request().from }}
            </span>
          }
        </span>
        <dz-router-status [status]="request().status" [word]="statusWord()" />
      </div>
      @if (request().preview) {
        <p class="ui-artrc__act" dir="auto" [attr.title]="request().preview">
          {{ request().preview }}
        </p>
      }
      <div class="ui-artrc__foot">
        <span class="ui-artrc__last">
          <span dir="auto">{{ targetName() || "In the queue" }}</span>
        </span>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterRequestCard {
  readonly request = input.required<RouterRequest>();
  readonly cardKey = input.required<string>();
  readonly active = input(false);
  readonly open = input(false);
  readonly lit = input(false);
  readonly label = input.required<string>();
  readonly targetName = input("");
  readonly icon = input<TemplateRef<unknown> | null>(null);
  readonly picked = output<void>();
  readonly focused = output<string>();

  protected readonly state = computed(() => nodeState(this.request().status));
  protected readonly rest = computed(() => {
    const status = this.request().status;
    return status !== "new" && status !== "routing";
  });
  protected readonly statusWord = computed(() => REQUEST_WORD[this.request().status]);
  protected readonly nodeStyle = computed(() =>
    cssText({ "--ui-artrc-c": "var(--ui-artrc-blue)" }),
  );

  protected activateCard(event: KeyboardEvent): void {
    activate(event, () => this.picked.emit());
  }
}

@Component({
  selector: "dz-router-mail",
  styles: [HOST],
  imports: [NgTemplateOutlet, RouterChannelIcon],
  template: `
    <div
      class="ui-artrc__mail"
      [attr.data-status]="request().status"
      [attr.data-open]="open() ? '' : null"
      [attr.aria-expanded]="open() ? 'true' : 'false'"
      aria-haspopup="dialog"
      [attr.tabindex]="active() ? 0 : -1"
      [attr.aria-label]="label()"
      [attr.data-key]="cardKey()"
      (focus)="focused.emit(cardKey())"
      (click)="picked.emit()"
      (keydown)="activateCard($event)"
    >
      <span class="ui-artrc__mail-title" dir="auto" [attr.title]="request().title">
        {{ request().title }}
      </span>
      <span class="ui-artrc__mail-meta">
        <span
          class="ui-artrc__mail-icon"
          aria-hidden="true"
          style="grid-template-columns: 12px; grid-template-rows: 12px"
        >
          @if (icon(); as mark) {
            <ng-container *ngTemplateOutlet="mark" />
          } @else {
            <dz-router-channel [channel]="request().channel" />
          }
        </span>
        <span class="ui-artrc__mail-from" dir="auto" [attr.title]="from()">
          {{ from() }}
        </span>
        @if (sure() !== null) {
          <b [attr.data-warn]="sure()! < 50 ? '' : null">{{ sure() }}%</b>
        }
      </span>
      @if (tags().length) {
        <span class="ui-artrc__mail-tags">
          @for (tag of tags(); track tag.label) {
            <span
              class="ui-artrc__mail-tag"
              [attr.data-color]="tag.color ? '' : null"
              dir="auto"
              [attr.title]="tag.label"
              [attr.style]="tagStyle(tag.color)"
            >
              {{ tag.label }}
            </span>
          }
        </span>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterMailCard {
  readonly request = input.required<RouterRequest>();
  readonly agentName = input.required<string>();
  readonly cardKey = input.required<string>();
  readonly active = input(false);
  readonly open = input(false);
  readonly icon = input<TemplateRef<unknown> | null>(null);
  readonly picked = output<void>();
  readonly focused = output<string>();

  protected readonly from = computed(() => fromLine(this.request()));
  protected readonly sure = computed(() => {
    const confidence = this.request().confidence;
    return typeof confidence === "number" ? Math.round(confidence * 100) : null;
  });
  protected readonly tags = computed(() =>
    (this.request().tags ?? [])
      .slice(0, 3)
      .map((tag) => (typeof tag === "string" ? { label: tag, color: undefined } : tag)),
  );
  protected readonly label = computed(() => {
    const request = this.request();
    const confidence = this.sure();
    return `${request.title}${request.from ? `, from ${fromLine(request)}` : ""}, in ${this.agentName()}'s inbox${confidence !== null ? `, ${confidence}% sure` : ""}`;
  });

  protected tagStyle(color: string | undefined): string | null {
    return color ? cssText({ "--ui-artrc-t": color }) : null;
  }

  protected activateCard(event: KeyboardEvent): void {
    activate(event, () => this.picked.emit());
  }
}

@Component({
  selector: "dz-router-lane",
  styles: [HOST],
  imports: [
    NgTemplateOutlet,
    RouterPixel,
    RouterStatusBadge,
    RouterArrow,
    RouterFloor,
    RouterMailCard,
  ],
  template: `
    <div class="ui-artrc__lane" role="listitem">
      <div
        class="ui-artrc__node"
        data-kind="agent"
        [attr.data-status]="agent().status ?? 'idle'"
        [attr.data-rest]="lit() ? null : ''"
        [attr.data-dim]="dim() ? '' : null"
        [attr.data-open]="open() ? '' : null"
        [attr.aria-pressed]="open() ? 'true' : 'false'"
        [attr.tabindex]="active() ? 0 : -1"
        [attr.aria-label]="label()"
        [attr.style]="nodeStyle()"
        [attr.data-key]="cardKey()"
        (focus)="focused.emit(cardKey())"
        (click)="toggled.emit()"
        (keydown)="activateCard($event)"
      >
        @if (lit()) {
          <dz-router-floor [side]="layout() === 'lanes' ? 'top' : 'left'" />
        }
        <div class="ui-artrc__top">
          <span class="ui-artrc__avatar" aria-hidden="true">
            <dz-router-pixel
              [id]="agent().id"
              [person]="agent().human ?? false"
              [busy]="agent().status === 'active'"
            />
          </span>
          <span class="ui-artrc__who">
            <span class="ui-artrc__name" dir="auto" [attr.title]="agent().name">
              {{ agent().name }}
            </span>
            @if (agent().model) {
              <span class="ui-artrc__model" [attr.title]="agent().model">
                @if (logo(); as mark) {
                  <span class="ui-artrc__model-logo" aria-hidden="true">
                    <ng-container *ngTemplateOutlet="mark" />
                  </span>
                }
                <span dir="auto">{{ agent().model }}</span>
              </span>
            }
          </span>
          <dz-router-status
            [status]="agent().status ?? 'idle'"
            [word]="statusWord()"
            [iconOnly]="true"
          />
        </div>
        @if (agent().activity) {
          <p class="ui-artrc__act" dir="auto" [attr.title]="agent().activity">
            {{ agent().activity }}
          </p>
        }
        <div class="ui-artrc__ctx">
          <span class="ui-artrc__meter" aria-hidden="true">
            <i [attr.style]="meterStyle()"></i>
          </span>
          <span class="ui-artrc__num">{{ count() }} in queue</span>
        </div>
        <div class="ui-artrc__foot">
          <span class="ui-artrc__last" [attr.title]="queue()[0]?.title ?? null">
            <dz-router-arrow />
            <span dir="auto">{{ queue()[0]?.title ?? "Nothing yet" }}</span>
          </span>
        </div>
      </div>
      <div
        class="ui-artrc__inbox"
        [attr.aria-label]="agent().name + '\\'s task queue'"
        [attr.data-dim]="dim() ? '' : null"
      >
        <div class="ui-artrc__inbox-head">
          <span>Task queue</span>
          <span class="ui-artrc__inbox-n">{{ queue().length }}</span>
        </div>
        @if (queue().length) {
          <ul class="ui-artrc__inbox-list">
            @for (request of queue(); track request.id) {
              <li>
                <dz-router-mail
                  [request]="request"
                  [agentName]="agent().name"
                  [cardKey]="'mail:' + request.id"
                  [active]="activeKey() === 'mail:' + request.id"
                  [open]="openId() === request.id"
                  [icon]="request.icon ?? null"
                  (picked)="picked.emit({ request, key: 'mail:' + request.id })"
                  (focused)="focused.emit($event)"
                />
              </li>
            }
          </ul>
        } @else {
          <p class="ui-artrc__inbox-empty">No tasks yet</p>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterAgentLane {
  readonly agent = input.required<RouterAgent>();
  readonly requests = input.required<RouterRequest[]>();
  readonly layout = input<"lanes" | "columns">("lanes");
  readonly active = input(false);
  readonly open = input(false);
  readonly dim = input(false);
  readonly lit = input(false);
  readonly modelLogo = input<TemplateRef<unknown> | null>(null);
  readonly color = input("");
  readonly activeKey = input<string | null>(null);
  readonly openId = input<string | null>(null);
  readonly toggled = output<void>();
  readonly picked = output<{ request: RouterRequest; key: string }>();
  readonly focused = output<string>();

  protected readonly cardKey = computed(() => `agent:${this.agent().id}`);
  protected readonly queue = computed(() =>
    this.requests().filter(
      (request) =>
        request.to === this.agent().id &&
        (request.status === "routed" ||
          request.status === "escalated" ||
          request.status === "done"),
    ),
  );
  protected readonly count = computed(() => this.agent().queue ?? this.queue().length);
  protected readonly statusWord = computed(() => WORD[this.agent().status ?? "idle"]);
  protected readonly label = computed(() => {
    const agent = this.agent();
    const head = agent.model ? `${agent.name}, ${agent.model}` : agent.name;
    let tail = WORD[agent.status ?? "idle"];
    if (agent.activity) tail += `, ${agent.activity}`;
    return `${head}: ${tail}`;
  });
  protected readonly logo = computed(() => this.agent().logo ?? this.modelLogo());
  protected readonly nodeStyle = computed(() =>
    cssText({ "--ui-artrc-c": this.color() || "var(--ui-artrc-ink)" }),
  );
  protected readonly meterStyle = computed(() =>
    cssText({
      width: `${Math.round(Math.min(1, Math.max(0, this.agent().load ?? 0)) * 100)}%`,
    }),
  );

  protected activateCard(event: KeyboardEvent): void {
    activate(event, () => this.toggled.emit());
  }
}

@Component({
  selector: "dz-router-score",
  styles: [HOST],
  imports: [RouterPixel],
  template: `
    <span class="ui-artrc__score-mark" aria-hidden="true">
      <dz-router-pixel [id]="agent().id" [person]="agent().human ?? false" />
    </span>
    <span class="ui-artrc__score-name" dir="auto">{{ agent().name }}</span>
    <span class="ui-artrc__score-bar" aria-hidden="true">
      <i [attr.style]="barStyle()"></i>
    </span>
    <span class="ui-artrc__score-num">{{ percent() }}%</span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouterScore {
  readonly agent = input.required<RouterAgent>();
  readonly percent = input.required<number>();
  protected readonly barStyle = computed(() => cssText({ width: `${this.percent()}%` }));
}

@Component({
  selector: "dz-agent-router",
  styles: [HOST],
  imports: [
    NgTemplateOutlet,
    RouterFloor,
    RouterPixel,
    RouterStatusBadge,
    RouterArrow,
    RouterRequestCard,
    RouterAgentLane,
    RouterScore,
  ],
  template: `
    <section
      [attr.class]="rootClass()"
      [attr.data-wide]="wide() ? '' : null"
      [attr.aria-label]="name()"
      #section
    >
      <header class="ui-artrc__bar">
        <span class="ui-artrc__title" dir="auto" [attr.title]="name()">{{ name() }}</span>
        <span class="ui-artrc__sum">
          @if (counts().routing) {
            <span class="ui-artrc__sum-run">{{ counts().routing }} routing</span>
          }
          @if (counts().escalated) {
            <span class="ui-artrc__sum-wait">{{ counts().escalated }} need you</span>
          }
          @if (counts().routed) {
            <span>{{ counts().routed }} routed</span>
          }
        </span>
      </header>
      <div
        class="ui-artrc__map"
        [attr.data-layout]="layout()"
        role="group"
        [attr.aria-label]="name()"
        #map
        (keydown)="onMapKeyDown($event)"
      >
        <svg
          class="ui-artrc__links"
          [attr.width]="geo()?.width ?? 0"
          [attr.height]="geo()?.height ?? 0"
          aria-hidden="true"
        >
          @if (humanPoint(); as point) {
            <mask
              [attr.id]="uid + '-out'"
              maskUnits="userSpaceOnUse"
              [attr.x]="point.left - 48"
              [attr.y]="point.top - 8"
              [attr.width]="maskWidth(point)"
              height="16"
            >
              <linearGradient
                [attr.id]="uid + '-gone'"
                gradientUnits="userSpaceOnUse"
                [attr.x1]="point.left - 44"
                [attr.x2]="geo()?.width ?? 0"
                y1="0"
                y2="0"
              >
                <stop offset="0.25" stopColor="#fff" />
                <stop offset="1" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
              <rect
                [attr.x]="point.left - 48"
                [attr.y]="point.top - 8"
                [attr.width]="maskWidth(point)"
                height="16"
                [attr.fill]="'url(#' + uid + '-gone)'"
              />
            </mask>
          }
          @for (edge of geo()?.edges ?? []; track edge.key) {
            <path class="ui-artrc__ghost" [attr.d]="edge.d" />
          }
          @for (edge of geo()?.edges ?? []; track edge.key) {
            <path
              [attr.d]="edge.d"
              pathLength="1"
              class="ui-artrc__link"
              [attr.data-rest]="restOf(edge) ? '' : null"
            />
          }
          @if (humanPoint(); as point) {
            <path
              [attr.d]="'M ' + (point.left - 44) + ' ' + point.top + 'H ' + (geo()?.width ?? 0)"
              pathLength="1"
              class="ui-artrc__link"
              data-rest=""
              [attr.mask]="'url(#' + uid + '-out)'"
            />
          }
        </svg>
        <svg
          class="ui-artrc__links ui-artrc__dots"
          [attr.width]="geo()?.width ?? 0"
          [attr.height]="geo()?.height ?? 0"
          aria-hidden="true"
        >
          @for (dot of geo()?.dots ?? []; track dot.x + ":" + dot.y) {
            <circle
              [attr.cx]="dot.x"
              [attr.cy]="dot.y"
              r="3"
              class="ui-artrc__dot"
              [attr.data-rest]="flash() ? null : ''"
            />
          }
        </svg>
        @if (lightPath(); as d) {
          <svg
            class="ui-artrc__links ui-artrc__light"
            [attr.width]="geo()?.width ?? 0"
            [attr.height]="geo()?.height ?? 0"
            aria-hidden="true"
          >
            <path #light [attr.d]="d" pathLength="1" />
          </svg>
        }

        @if (layout() === "lanes") {
          <div class="ui-artrc__slot">
            <div role="group" aria-label="Incoming">
              @if (top(); as request) {
                <dz-router-request
                  [request]="request"
                  [cardKey]="'req:' + request.id"
                  [active]="activeKey() === 'req:' + request.id"
                  [open]="panel()?.id === request.id"
                  [lit]="flash()?.edge === 'in' && top()?.id === request.id"
                  [label]="requestLabel(request)"
                  [targetName]="request.to ? nameIn(request.to) : ''"
                  [icon]="request.icon ?? null"
                  (picked)="showPanel(request, 'req:' + request.id)"
                  (focused)="focusKey.set($event)"
                />
              } @else {
                <p class="ui-artrc__slot-empty">No requests yet</p>
              }
            </div>
          </div>
        } @else {
          <div class="ui-artrc__col" data-col="in">
            <div role="group" aria-label="Incoming">
              @if (shown().length) {
                @for (request of shown(); track request.id) {
                  <dz-router-request
                    [request]="request"
                    [cardKey]="'req:' + request.id"
                    [active]="activeKey() === 'req:' + request.id"
                    [open]="panel()?.id === request.id"
                    [lit]="flash()?.edge === 'in' && top()?.id === request.id"
                    [label]="requestLabel(request)"
                    [targetName]="request.to ? nameIn(request.to) : ''"
                    [icon]="request.icon ?? null"
                    (picked)="showPanel(request, 'req:' + request.id)"
                    (focused)="focusKey.set($event)"
                  />
                }
              } @else {
                <p class="ui-artrc__empty">No requests yet</p>
              }
            </div>
          </div>
        }

        <div class="ui-artrc__col" data-col="hub">
          <div
            class="ui-artrc__node"
            data-kind="router"
            [attr.data-status]="routerStatus()"
            [attr.data-rest]="flash()?.edge === 'in' ? null : ''"
            [attr.tabindex]="activeKey() === 'router' ? 0 : -1"
            [attr.aria-label]="routerLabel()"
            [attr.style]="routerStyle()"
            data-key="router"
            (focus)="focusKey.set('router')"
          >
            @if (flash()?.edge === "in") {
              <dz-router-floor side="top" />
            }
            <div class="ui-artrc__top">
              <span class="ui-artrc__avatar" aria-hidden="true">
                <dz-router-pixel
                  [id]="router().id"
                  [person]="router().human ?? false"
                  [busy]="routerStatus() === 'active' || counts().routing > 0"
                />
              </span>
              <span class="ui-artrc__who">
                <span class="ui-artrc__name" dir="auto" [attr.title]="router().name">
                  {{ router().name }}
                </span>
                @if (router().model) {
                  <span class="ui-artrc__model" [attr.title]="router().model">
                    @if (routerLogo(); as mark) {
                      <span class="ui-artrc__model-logo" aria-hidden="true">
                        <ng-container *ngTemplateOutlet="mark" />
                      </span>
                    }
                    <span dir="auto">{{ router().model }}</span>
                  </span>
                }
              </span>
              <dz-router-status [status]="routerStatus()" [word]="routerWord()" />
            </div>
            @if (router().activity) {
              <p
                class="ui-artrc__act"
                dir="auto"
                [attr.title]="router().activity"
                [attr.data-live]="routerStatus() === 'active' ? '' : null"
              >
                {{ router().activity }}
              </p>
            }
            <div
              class="ui-artrc__ctx"
              [attr.data-tone]="routerSure() !== null && routerSure()! < 50 ? 'orange' : null"
            >
              <span class="ui-artrc__meter" aria-hidden="true">
                <i [attr.style]="routerMeter()"></i>
              </span>
              <span class="ui-artrc__num">{{ routerScoreWord() }}</span>
            </div>
            <div class="ui-artrc__foot">
              <span class="ui-artrc__last" [attr.title]="routerLast()?.title ?? null">
                <dz-router-arrow />
                <span dir="auto">{{ routerLast()?.title ?? "Nothing yet" }}</span>
              </span>
            </div>
          </div>
        </div>

        @if (human(); as person) {
          <span class="ui-artrc__human" [attr.title]="person.name" [attr.style]="humanStyle()">
            <span>Human</span>
            <span class="ui-artrc__human-more" aria-hidden="true">
              <span class="ui-artrc__human-n">
                <span>{{ humanCount() }}</span>
              </span>
            </span>
          </span>
        }

        @if (layout() === "lanes") {
          <div class="ui-artrc__row" role="list" aria-label="Agents" [attr.style]="rowStyle()">
            @for (agent of team(); track agent.id) {
              <dz-router-lane
                [agent]="agent"
                [requests]="requests()"
                [layout]="layout()"
                [active]="activeKey() === 'agent:' + agent.id"
                [open]="looked() === agent.id"
                [dim]="looked() !== null && looked() !== agent.id"
                [lit]="flash()?.edge === 'out' && flash()?.to === agent.id"
                [modelLogo]="modelLogo()"
                [color]="colorOf(agent)"
                [activeKey]="activeKey()"
                [openId]="panel()?.id ?? null"
                (toggled)="toggleLook(agent.id)"
                (focused)="focusKey.set($event)"
                (picked)="showPanel($event.request, $event.key)"
              />
            }
          </div>
        } @else {
          <div class="ui-artrc__col" data-col="out">
            <div role="list" aria-label="Agents">
              @for (agent of team(); track agent.id) {
                <dz-router-lane
                  [agent]="agent"
                  [requests]="requests()"
                  [layout]="layout()"
                  [active]="activeKey() === 'agent:' + agent.id"
                  [open]="looked() === agent.id"
                  [dim]="looked() !== null && looked() !== agent.id"
                  [lit]="flash()?.edge === 'out' && flash()?.to === agent.id"
                  [modelLogo]="modelLogo()"
                  [color]="colorOf(agent)"
                  [activeKey]="activeKey()"
                  [openId]="panel()?.id ?? null"
                  (toggled)="toggleLook(agent.id)"
                  (focused)="focusKey.set($event)"
                  (picked)="showPanel($event.request, $event.key)"
                />
              }
            </div>
          </div>
        }
      </div>
      <div class="ui-artrc__sr" aria-live="polite">{{ said() }}</div>
      @if (openRequest(); as request) {
        <div
          class="ui-artrc__panel"
          role="dialog"
          [attr.aria-label]="request.title"
          tabindex="-1"
          #panel
          popover="manual"
        >
          <div class="ui-artrc__panel-head">
            <span class="ui-artrc__panel-name" dir="auto" [attr.title]="request.title">
              {{ request.title }}
            </span>
            <button
              type="button"
              class="ui-artrc__panel-close"
              aria-label="Close"
              (click)="closePanel()"
            >
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M6 6L18 18M18 6L6 18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeWidth="2"
                />
              </svg>
            </button>
          </div>
          @if (request.preview) {
            <p class="ui-artrc__panel-task">{{ request.preview }}</p>
          }
          <div class="ui-artrc__scores">
            @for (entry of scores(); track entry.agent.id) {
              @if (canReroute()) {
                <button
                  type="button"
                  class="ui-artrc__score"
                  [attr.data-to]="request.to === entry.agent.id ? '' : null"
                  [attr.style]="scoreStyle(entry.agent)"
                  [attr.aria-label]="scoreLabel(request, entry.agent)"
                  (click)="reroute(request, entry.agent.id)"
                >
                  <dz-router-score [agent]="entry.agent" [percent]="entry.percent" />
                </button>
              } @else {
                <div
                  class="ui-artrc__score"
                  [attr.data-to]="request.to === entry.agent.id ? '' : null"
                  [attr.style]="scoreStyle(entry.agent)"
                >
                  <dz-router-score [agent]="entry.agent" [percent]="entry.percent" />
                </div>
              }
            }
          </div>
          @if (request.reason) {
            <p class="ui-artrc__reason">{{ request.reason }}</p>
          }
        </div>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentRouter {
  private static instances = 0;
  protected readonly uid = `dz-artrc-${(AgentRouter.instances += 1)}`;
  private readonly mapEl = viewChild<ElementRef<HTMLElement>>("map");
  private readonly sectionEl = viewChild<ElementRef<HTMLElement>>("section");
  private readonly panelEl = viewChild<ElementRef<HTMLElement>>("panel");
  private readonly lightEl = viewChild<ElementRef<SVGPathElement>>("light");
  private readonly destroyRef = inject(DestroyRef);

  readonly router = input.required<RouterAgent>();
  readonly agents = input.required<RouterAgent[]>();
  readonly requests = input.required<RouterRequest[]>();
  readonly layout = input<"lanes" | "columns">("lanes");
  readonly modelLogo = input<TemplateRef<unknown> | null>(null);
  readonly max = input(4);
  readonly title = input<string>();
  readonly status = input<RouterRequestStatus>();
  readonly channel = input<RouterChannel>();
  readonly className = input("");
  readonly onReroute = output<{ request: RouterRequest; agentId: string }>();
  readonly onSelect = output<RouterRequest>();

  protected readonly wide = signal(false);
  protected readonly geo = signal<Geometry | null>(null);
  protected readonly focusKey = signal<CardKey | null>(null);
  protected readonly looked = signal<string | null>(null);
  protected readonly panel = signal<{ id: string; anchor: CardKey } | null>(null);
  protected readonly said = signal("");
  protected readonly flash = signal<{ edge: "in" | "out"; to?: string; n: number } | null>(null);
  private seen: string | null = null;
  private measured = "";
  private readonly nodes = new Map<string, HTMLElement>();

  protected readonly name = computed(() => this.title() ?? "Agent router");
  protected readonly rootClass = computed(() => cn("ui-artrc", this.className()));

  protected readonly team = computed(() => this.agents().filter((agent) => !agent.human));
  protected readonly people = computed(() => this.agents().filter((agent) => agent.human));
  protected readonly top = computed(
    () =>
      this.requests().find((request) => request.status === "new" || request.status === "routing") ??
      this.requests()[0] ??
      null,
  );
  protected readonly shown = computed(() =>
    this.layout() === "lanes"
      ? this.top()
        ? [this.top()!]
        : []
      : this.requests().slice(0, Math.max(1, this.max())),
  );
  protected readonly order = computed(() => {
    const keys: CardKey[] = [];
    for (const request of this.shown()) keys.push(`req:${request.id}`);
    keys.push("router");
    for (const agent of this.team()) {
      keys.push(`agent:${agent.id}`);
      for (const item of this.queueOf(agent.id)) keys.push(`mail:${item.id}`);
    }
    return keys;
  });
  protected readonly activeKey = computed(() => {
    const focused = this.focusKey();
    return focused && this.order().includes(focused) ? focused : (this.order()[0] ?? null);
  });
  protected readonly openRequest = computed(() => {
    const panel = this.panel();
    return panel ? (this.requests().find((request) => request.id === panel.id) ?? null) : null;
  });
  protected readonly counts = computed(() => ({
    routing: this.requests().filter((request) => request.status === "routing").length,
    escalated: this.requests().filter((request) => request.status === "escalated").length,
    routed: this.requests().filter((request) => request.status === "routed").length,
  }));
  protected readonly signature = computed(
    () =>
      `${this.layout()}|${this.wide() ? 1 : 0}|${this.shown()
        .map((item) => item.id)
        .join(",")}|${this.team()
        .map((item) => item.id)
        .join(",")}|${this.requests()
        .map((item) => `${item.id}:${item.status}`)
        .join(",")}`,
  );
  protected readonly human = computed(() => this.people()[0]);
  protected readonly humanCount = computed(() => {
    const human = this.human();
    return human
      ? this.requests().filter(
          (request) => request.to === human.id && request.status === "escalated",
        ).length
      : 0;
  });
  protected readonly humanPoint = computed(() => this.geo()?.human ?? null);
  protected readonly humanStyle = computed(() => {
    const point = this.humanPoint();
    return cssText({ left: `${point?.left ?? 0}px`, top: `${point?.top ?? 0}px` });
  });
  protected readonly rowStyle = computed(() =>
    cssText({ "--ui-artrc-n": this.wide() ? Math.max(1, this.team().length) : 1 }),
  );
  protected readonly lightPath = computed(() => {
    const flash = this.flash();
    if (!flash) return null;
    const edgeKey = flash.edge === "in" ? "in" : `out:${flash.to}`;
    return (
      this.geo()?.edges.find(
        (edge) => edge.key === edgeKey || (flash.edge === "in" && edge.key.startsWith("in")),
      )?.d ?? null
    );
  });
  protected readonly routerStatus = computed(() => this.router().status ?? "idle");
  protected readonly routerWord = computed(() => WORD[this.routerStatus()]);
  protected readonly routerSure = computed(() => {
    const reading = this.routerReading();
    return typeof reading?.confidence === "number" ? Math.round(reading.confidence * 100) : null;
  });
  protected readonly routerScoreWord = computed(() => {
    const sure = this.routerSure();
    return sure !== null ? `${sure}% sure` : "No score yet";
  });
  protected readonly routerMeter = computed(() => cssText({ width: `${this.routerSure() ?? 0}%` }));
  protected readonly routerLast = computed(() =>
    this.requests().find(
      (request) => request.to && request.status !== "new" && request.status !== "routing",
    ),
  );
  protected readonly routerReading = computed(() => {
    const top = this.top();
    return top && top.status === "routing" ? top : this.routerLast();
  });
  protected readonly routerLabel = computed(() => {
    const router = this.router();
    const head = router.model ? `${router.name}, ${router.model}` : router.name;
    return `${head}: ${WORD[this.routerStatus()]}${router.activity ? `, ${router.activity}` : ""}`;
  });
  protected readonly routerStyle = computed(() =>
    cssText({ "--ui-artrc-c": "var(--ui-artrc-blue)" }),
  );
  protected readonly routerLogo = computed(() => this.router().logo ?? this.modelLogo());
  protected readonly scores = computed(() => {
    const request = this.openRequest();
    if (!request) return [] as { agent: RouterAgent; score: number; percent: number }[];
    return this.agents()
      .map((agent) => ({
        agent,
        score: Math.min(1, Math.max(0, request.scores?.[agent.id] ?? 0)),
      }))
      .toSorted((left, right) => right.score - left.score)
      .map((entry) => ({
        agent: entry.agent,
        score: entry.score,
        percent: Math.round(entry.score * 100),
      }));
  });

  constructor() {
    effect((onCleanup) => {
      const signature = this.flashSignature();
      const previous = this.seen;
      this.seen = signature;
      if (previous === null || previous === signature) return;
      const requests = this.requests();
      const routing = requests.find((request) => request.status === "routing");
      const settled = requests.find(
        (request) => (request.status === "routed" || request.status === "escalated") && request.to,
      );
      const next: { edge: "in" | "out"; to?: string; n: number } | null = routing
        ? { edge: "in", n: Date.now() }
        : settled
          ? { edge: "out", to: settled.to, n: Date.now() }
          : null;
      const timer = window.setTimeout(() => this.flash.set(next), 0);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      const flash = this.flash();
      if (!flash) return;
      const timer = window.setTimeout(() => this.flash.set(null), 1100);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect((onCleanup) => {
      const flash = this.flash();
      if (!flash) return;
      const requests = this.requests();
      let message: string | null = null;
      if (flash.edge === "in") {
        const routing = requests.find((request) => request.status === "routing");
        if (routing) message = `${routing.title} is with ${this.router().name}.`;
      } else {
        const settled = requests.find(
          (request) =>
            request.to === flash.to &&
            (request.status === "routed" || request.status === "escalated"),
        );
        if (settled) {
          const sure =
            typeof settled.confidence === "number"
              ? `, ${Math.round(settled.confidence * 100)}% sure`
              : "";
          message = `${settled.title} went to ${this.nameIn(settled.to)}${sure}.`;
        }
      }
      if (!message) return;
      const text = message;
      const timer = window.setTimeout(() => this.said.set(text), 0);
      onCleanup(() => window.clearTimeout(timer));
    });

    // Geometry is measured after the DOM settles so every card has a box.
    afterRenderEffect(() => {
      this.signature();
      this.measure();
    });

    // The panel needs a box before it can be positioned next to its anchor.
    effect(() => {
      const panel = this.panel();
      const element = this.panelEl()?.nativeElement;
      if (!panel || !element) return;
      if (typeof element.showPopover === "function" && !element.matches(":popover-open")) {
        element.showPopover();
      }
      const anchor = this.nodeOf(panel.anchor);
      const rect = anchor?.getBoundingClientRect();
      const width = element.offsetWidth;
      const height = element.offsetHeight || 160;
      const pad = 8;
      const gap = 6;
      if (!rect) return;
      const spaceBelow = window.innerHeight - rect.bottom - pad;
      const spaceAbove = rect.top - pad;
      let side: "up" | "right" | "left" | undefined;
      let topPx: number;
      let left: number;
      if (height + gap > spaceBelow && height + gap > spaceAbove) {
        side = window.innerWidth - rect.right - pad >= width + gap ? "right" : "left";
        left = side === "right" ? rect.right + gap : Math.max(pad, rect.left - width - gap);
        topPx = Math.min(Math.max(pad, rect.top), Math.max(pad, window.innerHeight - height - pad));
      } else if (spaceBelow >= height + gap) {
        topPx = rect.bottom + gap;
        left = rect.left + rect.width / 2 - width / 2;
      } else {
        side = "up";
        topPx = Math.max(pad, rect.top - height - gap);
        left = rect.left + rect.width / 2 - width / 2;
      }
      left = Math.min(Math.max(pad, left), Math.max(pad, window.innerWidth - width - pad));
      element.style.left = `${left}px`;
      element.style.top = `${topPx}px`;
      element.dataset.side = side ?? "down";
      element.focus();
    });

    effect((onCleanup) => {
      if (!this.panel()) return;
      const onKey = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          event.preventDefault();
          this.closePanel();
        }
      };
      const onPointer = (event: PointerEvent) => {
        const target = event.target;
        const element = this.panelEl()?.nativeElement;
        if (!(target instanceof Node) || !element) return;
        if (element.contains(target)) return;
        const panel = this.panel();
        if (panel && this.nodeOf(panel.anchor)?.contains(target)) return;
        this.closePanel();
      };
      document.addEventListener("keydown", onKey);
      document.addEventListener("pointerdown", onPointer);
      onCleanup(() => {
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onPointer);
      });
    });

    effect((onCleanup) => {
      const path = this.lightEl()?.nativeElement;
      const flash = this.flash();
      const d = this.lightPath();
      if (!path || !flash || !d) return;
      if (typeof path.getTotalLength !== "function" || typeof path.animate !== "function") return;
      const total = path.getTotalLength();
      if (!total) return;
      const animation = path.animate(
        [
          { strokeDasharray: `0 ${total}`, strokeDashoffset: 0, opacity: 0 },
          { opacity: 1, offset: 0.12 },
          {
            strokeDasharray: `${total * 0.24} ${total}`,
            strokeDashoffset: -total * 0.18,
            opacity: 1,
            offset: 0.8,
          },
          { strokeDasharray: `0 ${total}`, strokeDashoffset: -total * 0.42, opacity: 0 },
        ],
        { duration: 1000, easing: "cubic-bezier(0.32, 0.72, 0.24, 1)", fill: "forwards" },
      );
      onCleanup(() => animation.cancel());
    });

    afterNextRender(() => {
      const element = this.sectionEl()?.nativeElement;
      if (!element || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver((entries) => {
        const entry = entries[0];
        if (entry) this.wide.set(entry.contentRect.width >= 560);
      });
      observer.observe(element);
      this.destroyRef.onDestroy(() => observer.disconnect());
    });

    effect((onCleanup) => {
      const element = this.mapEl()?.nativeElement;
      this.signature();
      if (!element || typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.measure());
      observer.observe(element);
      const current = new Set(element.querySelectorAll("[data-key]"));
      for (const node of current) observer.observe(node);
      onCleanup(() => observer.disconnect());
    });
  }

  protected canReroute(): boolean {
    return hasListeners(this.onReroute);
  }

  protected maskWidth(point: { left: number }): number {
    return Math.max(0, (this.geo()?.width ?? 0) - point.left + 48);
  }

  private flashSignature(): string {
    return this.requests()
      .map((request) => `${request.id}:${request.status}:${request.to ?? ""}`)
      .join("|");
  }

  private measure(): void {
    const element = this.mapEl()?.nativeElement;
    if (!element || typeof ResizeObserver === "undefined") return;
    this.nodes.clear();
    for (const node of element.querySelectorAll<HTMLElement>("[data-key]")) {
      const key = node.getAttribute("data-key");
      if (key) this.nodes.set(key, node);
    }
    const box = element.getBoundingClientRect();
    // Scaled preview panes report transformed rects; the SVG is drawn in
    // layout pixels, so divide by the transform scale.
    const scale = element.offsetWidth ? box.width / element.offsetWidth : 1;
    const at = (key: string) => {
      const node = this.nodes.get(key);
      if (!node) return null;
      const rect = node.getBoundingClientRect();
      return {
        left: (rect.left - box.left) / scale,
        top: (rect.top - box.top) / scale,
        right: (rect.right - box.left) / scale,
        bottom: (rect.bottom - box.top) / scale,
        cx: (rect.left - box.left + rect.width / 2) / scale,
        cy: (rect.top - box.top + rect.height / 2) / scale,
      };
    };
    const next: Geometry = {
      width: Math.round(box.width / scale),
      height: Math.round(box.height / scale),
      edges: [],
      dots: [],
      human: null,
    };
    const dot = (x: number, y: number) => {
      if (!next.dots.some((item) => Math.abs(item.x - x) < 0.5 && Math.abs(item.y - y) < 0.5))
        next.dots.push({ x, y });
    };
    const hub = at("router");
    if (this.layout() === "lanes") {
      const first = this.shown()[0] ? at(`req:${this.shown()[0]!.id}`) : null;
      if (first && hub) {
        next.edges.push({ key: "in", d: `M ${first.cx} ${first.bottom}V ${hub.top}` });
        dot(first.cx, first.bottom);
      }
      if (hub) {
        for (const agent of this.team()) {
          const lane = at(`agent:${agent.id}`);
          if (!lane) continue;
          const dx = lane.cx - hub.cx;
          const mid = hub.bottom + 20;
          const radius = 8;
          const d =
            Math.abs(dx) < 0.5
              ? `M ${hub.cx} ${hub.bottom}V ${lane.top}`
              : `M ${hub.cx} ${hub.bottom}V ${mid - radius}Q ${hub.cx} ${mid} ${hub.cx + (dx > 0 ? radius : -radius)} ${mid}H ${lane.cx - (dx > 0 ? radius : -radius)}Q ${lane.cx} ${mid} ${lane.cx} ${mid + radius}V ${lane.top}`;
          next.edges.push({ key: `out:${agent.id}`, d });
        }
        if (this.team().length) dot(hub.cx, hub.bottom);
        next.human = { left: hub.right + 44, top: hub.cy };
        dot(hub.right, hub.cy);
      }
    } else {
      for (const request of this.shown()) {
        const node = at(`req:${request.id}`);
        if (!node || !hub) continue;
        next.edges.push({
          key: `in:${request.id}`,
          d: bend(node.right, node.cy, hub.left, hub.cy),
        });
        dot(node.right, node.cy);
      }
      if (hub) {
        for (const agent of this.team()) {
          const lane = at(`agent:${agent.id}`);
          if (!lane) continue;
          next.edges.push({
            key: `out:${agent.id}`,
            d: bend(hub.right, hub.cy, lane.left, lane.cy),
          });
        }
        if (this.team().length) dot(hub.right, hub.cy);
        next.human = { left: hub.right + 44, top: hub.cy };
      }
    }
    const mark = JSON.stringify(next);
    if (mark !== this.measured) {
      this.measured = mark;
      this.geo.set(next);
    }
  }

  protected nameIn(id: string | undefined): string {
    if (!id) return "";
    if (id === this.router().id || id === "router") return this.router().name;
    return this.agents().find((agent) => agent.id === id)?.name ?? id;
  }

  protected colorOf(agent: RouterAgent): string {
    if (agent.color) return agent.color;
    if (agent.human) return "var(--ui-artrc-ink)";
    const index = this.team().indexOf(agent);
    return MARK_COLORS[(index < 0 ? 0 : index) % MARK_COLORS.length]!;
  }

  protected queueOf(agentId: string): RouterRequest[] {
    return this.requests().filter(
      (request) =>
        request.to === agentId &&
        (request.status === "routed" ||
          request.status === "escalated" ||
          request.status === "done"),
    );
  }

  protected requestLabel(request: RouterRequest): string {
    const head = request.from ? `${request.title}, from ${request.from}` : request.title;
    let tail = REQUEST_WORD[request.status];
    if (request.to) tail += `, to ${this.nameIn(request.to)}`;
    if (typeof request.confidence === "number")
      tail += `, ${Math.round(request.confidence * 100)}% sure`;
    return `${head}: ${tail}`;
  }

  protected scoreStyle(agent: RouterAgent): string {
    return cssText({ "--ui-artrc-c": this.colorOf(agent) });
  }

  protected scoreLabel(request: RouterRequest, agent: RouterAgent): string {
    return `Send ${request.title} to ${agent.name}${request.to === agent.id ? ", it went there" : ""}`;
  }

  protected restOf(edge: Edge): boolean {
    const flash = this.flash();
    if (!flash) return true;
    if (edge.key === (flash.edge === "in" ? "in" : `out:${flash.to}`)) return false;
    return !(flash.edge === "in" && edge.key.startsWith("in"));
  }

  protected nodeOf(key: string): HTMLElement | undefined {
    const element = this.mapEl()?.nativeElement;
    if (!element) return undefined;
    return (
      this.nodes.get(key) ?? element.querySelector<HTMLElement>(`[data-key="${key}"]`) ?? undefined
    );
  }

  protected focusNode(key: string): void {
    this.nodeOf(key)?.focus();
  }

  protected showPanel(request: RouterRequest, anchor: CardKey): void {
    const current = this.panel();
    this.panel.set(current?.id === request.id ? null : { id: request.id, anchor });
    if (current?.id !== request.id) this.onSelect.emit(request);
  }

  protected closePanel(): void {
    const anchor = this.panel()?.anchor;
    this.panel.set(null);
    if (anchor) this.focusNode(anchor);
  }

  protected toggleLook(agentId: string): void {
    this.looked.set(this.looked() === agentId ? null : agentId);
  }

  protected reroute(request: RouterRequest, agentId: string): void {
    this.onReroute.emit({ request, agentId });
    this.closePanel();
  }

  protected move(key: CardKey): void {
    this.focusKey.set(key);
    this.focusNode(key);
  }

  protected onMapKeyDown(event: KeyboardEvent): void {
    const order = this.order();
    if (!order.length) return;
    const current = order.findIndex((key) => this.nodeOf(key) === document.activeElement);
    const index = current >= 0 ? current : order.indexOf(this.activeKey() ?? "");
    const previous = (offset: number) =>
      this.move(order[(index + offset + order.length) % order.length]!);
    switch (event.key) {
      case "ArrowLeft":
      case "ArrowUp":
        event.preventDefault();
        previous(-1);
        return;
      case "ArrowRight":
      case "ArrowDown":
        event.preventDefault();
        previous(1);
        return;
      case "Home":
        event.preventDefault();
        this.move(order[0]!);
        return;
      case "End":
        event.preventDefault();
        this.move(order[order.length - 1]!);
        return;
      case "Enter":
      case " ": {
        const key = order[index];
        if (!key) return;
        event.preventDefault();
        if (key === "router") return;
        if (key.startsWith("agent:")) {
          this.toggleLook(key.slice(6));
          return;
        }
        const id = key.slice(key.indexOf(":") + 1);
        const request = this.requests().find((item) => item.id === id);
        if (request) this.showPanel(request, key);
        return;
      }
      case "Escape":
        if (this.panel()) this.closePanel();
        else if (this.looked()) this.looked.set(null);
        return;
      default:
    }
  }
}
