import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Directive,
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
import { Popover as UiPopover, PopoverContent as UiPopoverContent } from "@ui-sdk/angular/popover";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-crew/agent-crew.css";

export type TeamStatus = "active" | "idle" | "paused" | "waiting" | "done" | "failed";

export interface TeamTool {
  logo?: TemplateRef<unknown> | null;
  name: string;
}

export interface TeamRelay {
  id: string;
  from: string;
  to: string;
  label?: string;
}

export interface TeamAgent {
  id: string;
  name: string;
  status: TeamStatus;
  activity?: string;
  context?: number;
  contextLimit?: number;
  model?: string;
  modelLogo?: TemplateRef<unknown> | null;
  tools?: TeamTool[];
  last?: { from: string; text: string };
  task?: string;
  started?: number;
  ended?: number;
  cost?: number;
  logo?: TemplateRef<unknown> | null;
  children?: TeamAgent[];
}

export interface TeamProject {
  id: string;
  name: string;
  working?: number;
  attention?: number;
}

export type TeamSteerAction =
  | "message"
  | "pause"
  | "stop"
  | "resume"
  | "approve"
  | "decline"
  | "retry";

export interface AgentCrewProps {
  root: TeamAgent;
  relays?: TeamRelay[];
  title?: string;
  projects?: TeamProject[];
  project?: string;
  onProjectChange?: (id: string) => void;
  onSteer?: (agent: TeamAgent, action: TeamSteerAction, message?: string) => void;
  onSelect?: (agent: TeamAgent) => void;
  renderCost?: (amount: number) => string;
  className?: string;
}

const STATUS_LABEL: Record<TeamStatus, string> = {
  active: "Working",
  idle: "Idle",
  paused: "Paused",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
};

const STEER_ANNOUNCE: Record<TeamSteerAction, string> = {
  message: "Sent to",
  pause: "Paused",
  resume: "Resumed",
  stop: "Stopped",
  retry: "Retrying",
  approve: "Approved for",
  decline: "Declined for",
};

const NO_RELAYS: TeamRelay[] = [];
const NO_PROJECTS: TeamProject[] = [];

const LEAD = "var(--ui-acrc-blue)";
const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(95, 200, 138, 0.9)",
  "rgba(238, 62, 158, 0.8)",
  "rgba(94, 106, 210, 0.85)",
] as const;
const MARK_DELAY = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const RAIL = 44;
const LAYERS = 8;
const GLIDE_SCALE = 520;
const FLOOR_MS = 950;

const HOST = ":where(:host) { display: contents; }";

function formatMoney(amount: number): string {
  if (amount > 0 && amount < 0.005) return "<$0.01";
  return `$${amount < 10 ? amount.toFixed(2) : Math.round(amount).toLocaleString("en-US")}`;
}

function formatClock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function formatTokens(count: number): string {
  if (count >= 1_000_000) return `${Number((count / 1_000_000).toFixed(1))}M`;
  if (count >= 1000) return `${Math.round(count / 1000)}k`;
  return `${Math.round(count)}`;
}

function clampContext(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function usedTokens(agent: TeamAgent): number {
  return clampContext(agent.context) * (agent.contextLimit ?? 0);
}

function flatPct(context?: number): number {
  return Math.round(clampContext(context) * 100);
}

function resting(status: TeamStatus): boolean {
  return status === "idle" || status === "done" || status === "paused";
}

function flatten(agent: TeamAgent): TeamAgent[] {
  const out: TeamAgent[] = [agent];
  for (const child of agent.children ?? []) out.push(...flatten(child));
  return out;
}

function depthBelow(agent: TeamAgent): number {
  const children = agent.children ?? [];
  if (children.length === 0) return 0;
  return Math.max(...children.map((child) => depthBelow(child) + 1));
}

function requiredWidth(children: TeamAgent[], card: number, indent: number): number {
  return (
    children.reduce((sum, child) => sum + card + indent * Math.max(1, depthBelow(child)), 0) +
    Math.max(0, children.length - 1) * 8
  );
}

/** Pixel mark: a 3×3 grid whose lit cells twinkle while the agent works. */
function patternOf(id: string): boolean[] {
  let seed = 0;
  for (const char of id) seed = (seed * 31 + char.charCodeAt(0)) >>> 0;
  for (let attempt = 0; attempt < 64; attempt += 1) {
    const bits = (seed >> (attempt % 26)) & 63;
    const row = [0, 1, 2].flatMap((cell) => {
      const bit = (bits >> (cell * 2)) & 1;
      const next = (bits >> (cell * 2 + 1)) & 1;
      return [bit, next, bit];
    });
    if (row.filter(Boolean).length >= 5) return row.map(Boolean);
    seed = (seed * 1103515245 + 12345) >>> 0;
  }
  return [1, 0, 1, 0, 1, 0, 1, 0, 1].map(Boolean);
}

interface FloorShape {
  k: number;
  v1: [number, number];
  c: [number, number];
  l: [number, number];
  bottom: number;
  r: [number, number];
  v4: [number, number];
  v3: [number, number];
  m2: [number, number];
  m1: [number, number];
  v2: [number, number];
}

const FLOOR_BIG: FloorShape = {
  k: 1,
  v1: [926.8, 565.8],
  c: [302.1, 297.3],
  l: [291.3, 291.3],
  bottom: 1222.8,
  r: [3155.8, 361.3],
  v4: [2493.8, 565.8],
  v3: [2189.3, 565.8],
  m2: [1898.8, 428.8],
  m1: [1510.8, 428.8],
  v2: [1230.8, 565.8],
};

const FLOOR_SMALL: FloorShape = {
  k: 0.8427,
  v1: [781.039, 476.815],
  c: [254.588, 250.543],
  l: [245.486, 245.486],
  bottom: 1030.49,
  r: [2659.48, 304.477],
  v4: [2101.59, 476.815],
  v3: [1844.98, 476.815],
  m2: [1600.17, 361.361],
  m1: [1273.19, 361.361],
  v2: [1037.23, 476.815],
};

function floorPath(shape: FloorShape, phase: number): string {
  const wave = {
    l: 110 * Math.sin(phase),
    m: -110 * Math.sin(phase + 0.5),
    r: 110 * Math.sin(phase + 1),
    vL: 80 * Math.sin(phase + Math.PI / 2 + 0.25),
    vR: 80 * Math.sin(phase - Math.PI / 2 + 0.75),
  };
  const at = (point: [number, number], offset: number) => (point[1] + offset * shape.k).toFixed(1);
  return `M${shape.v1[0]} ${at(shape.v1, wave.vL)}C${shape.v1[0]} ${at(shape.v1, wave.vL)} ${shape.c[0]} ${at(shape.c, wave.l)} ${shape.l[0]} ${at(shape.l, wave.l)}V${shape.bottom}H${shape.r[0]}V${at(shape.r, wave.r)}L${shape.v4[0]} ${at(shape.v4, wave.vR)}H${shape.v3[0]}V${at(shape.v3, wave.vR)}L${shape.m2[0]} ${at(shape.m2, wave.m)}H${shape.m1[0]}V${at(shape.m1, wave.m)}L${shape.v2[0]} ${at(shape.v2, wave.vL)}H${shape.v1[0]}V${at(shape.v1, wave.vL)}Z`;
}

export const FLOOR_BIG_PATH = floorPath(FLOOR_BIG, 0);
export const FLOOR_SMALL_PATH = floorPath(FLOOR_SMALL, 0);

/* ---------------------------------------------------------------- helpers */

@Component({
  selector: "dz-acrc-mark",
  styles: [HOST],
  template: `
    <span class="ui-acrc__mark" [attr.data-busy]="busy() ? '' : null">
      @for (on of cells(); track $index) {
        <i [attr.data-on]="on ? '' : null" [attr.style]="delayStyle($index)"></i>
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AccrMark {
  readonly id = input.required<string>();
  readonly busy = input(false);
  protected readonly cells = computed(() => patternOf(this.id()));
  protected delayStyle(index: number): string {
    return `animation-delay: ${MARK_DELAY[index]}ms;`;
  }
}

@Component({
  selector: "dz-acrc-status",
  styles: [HOST],
  template: `
    @switch (status()) {
      @case ("active") {
        <svg
          class="ui-acrc__spin"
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
            strokeWidth="2.5"
          />
          <path
            d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2.5"
          />
        </svg>
      }
      @case ("done") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 14L8.5 17.5L19 6.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.4"
          />
        </svg>
      }
      @case ("failed") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
          <path
            d="M12 9V13"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.2"
          />
          <path
            d="M12 16.8V17"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.6"
          />
        </svg>
      }
      @case ("paused") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M9 6.5V17.5M15 6.5V17.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2.6"
          />
        </svg>
      }
      @case ("waiting") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M22 12C22 17.5228 17.5228 22 12 22C6.47715 22 2 17.5228 2 12C2 6.47715 6.47715 2 12 2C17.5228 2 22 6.47715 22 12Z"
            stroke="currentColor"
            strokeWidth="2"
          />
          <path
            d="M12 7.5V12L14.5 14.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
          />
        </svg>
      }
      @default {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="3.5" fill="currentColor" />
        </svg>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AccrStatus {
  readonly status = input.required<TeamStatus>();
}

type AccrIconName = "folder" | "chevron" | "check" | "close" | "arrow" | "send";

@Component({
  selector: "dz-acrc-icon",
  styles: [HOST],
  template: `
    @switch (name()) {
      @case ("folder") {
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M2.5 7.5C2.5 6.12 3.62 5 5 5H8.9C9.5 5 10.07 5.27 10.45 5.74L11.6 7.2C11.98 7.67 12.55 7.94 13.15 7.94H19C20.38 7.94 21.5 9.06 21.5 10.44V16.5C21.5 17.88 20.38 19 19 19H5C3.62 19 2.5 17.88 2.5 16.5V7.5Z"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      }
      @case ("chevron") {
        <svg
          class="ui-acrc__chev"
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M18 9C18 9 13.58 15 12 15C10.42 15 6 9 6 9"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
          />
        </svg>
      }
      @case ("check") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 14L8.5 17.5L19 6.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.2"
          />
        </svg>
      }
      @case ("close") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M18 6L6 18M6 6L18 18"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2"
          />
        </svg>
      }
      @case ("send") {
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M12 19V5M12 5L6 11M12 5L18 11"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.2"
          />
        </svg>
      }
      @default {
        <svg
          [attr.width]="size()"
          [attr.height]="size()"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M5 5V10.5C5 12.433 6.567 14 8.5 14H19M19 14L15 10M19 14L15 18"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
          />
        </svg>
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AccrIcon {
  readonly name = input.required<AccrIconName>();
  readonly size = input(11);
}

/* ------------------------------------------------- gradient-floor directive */

let floorUid = 0;

@Directive({ selector: "[dzAccrGradientFloor]" })
class AccrGradientFloor {
  readonly side = input<"top" | "left" | "bottom">("bottom");
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private frame = 0;

  constructor() {
    afterNextRender(() => {
      const el = this.host.nativeElement;
      const uid = `dz-acrc-gf-${(floorUid += 1)}`;
      const color = el.querySelector<SVGPathElement>(".ui-acrc__gf--color path");
      const light = el.querySelector<SVGPathElement>(".ui-acrc__gf--light path");
      const gradient = el.querySelector<SVGLinearGradientElement>("linearGradient");
      if (gradient) {
        gradient.id = `${uid}-fill`;
        color?.setAttribute("fill", `url(#${uid}-fill)`);
      }
      if (typeof requestAnimationFrame !== "function" || typeof performance === "undefined") {
        return;
      }
      const start = performance.now();
      const step = (now: number) => {
        const phase = ((now - start) / 1100) * Math.PI * 2;
        color?.setAttribute("d", floorPath(FLOOR_BIG, phase));
        light?.setAttribute("d", floorPath(FLOOR_SMALL, phase));
        if (now - start < FLOOR_MS) this.frame = requestAnimationFrame(step);
      };
      this.frame = requestAnimationFrame(step);
    });
    this.destroyRef.onDestroy(() => {
      if (this.frame) cancelAnimationFrame(this.frame);
    });
  }
}

/* ------------------------------------------------------ relay-light directive */

interface PathHop {
  d: string | undefined;
  back: boolean;
  color: string | undefined;
}

@Directive({ selector: "[dzAccrRelayLight]" })
class AccrRelayLight {
  readonly hops = input.required<PathHop[]>();
  readonly arrive = output<void>();
  readonly done = output<void>();
  private readonly host = inject<ElementRef<SVGGElement>>(ElementRef);
  private readonly destroyRef = inject(DestroyRef);
  private animations: Animation[] = [];
  private timer: number | undefined;

  constructor() {
    afterNextRender(() => this.animate());
    this.destroyRef.onDestroy(() => {
      if (this.timer !== undefined) window.clearTimeout(this.timer);
      for (const animation of this.animations) animation.cancel();
    });
  }

  private animate(): void {
    if (!this.hops().some((hop) => hop.d)) {
      this.arrive.emit();
      this.done.emit();
      return;
    }
    const paths = Array.from(this.host.nativeElement.querySelectorAll<SVGPathElement>("path"));
    let elapsed = 0;
    let failed = false;
    this.hops().forEach((hop, hopIndex) => {
      const row = paths.slice(hopIndex * LAYERS, hopIndex * LAYERS + LAYERS);
      const first = row[0];
      if (!first || !hop.d) return;
      let length = 0;
      try {
        length = first.getTotalLength();
      } catch {
        failed = true;
        return;
      }
      const duration = Math.max(380, Math.min(GLIDE_SCALE * 1.4, (length / 160) * GLIDE_SCALE));
      row.forEach((path, layer) => {
        if (typeof path.animate !== "function") {
          failed = true;
          return;
        }
        const dash = (RAIL * (LAYERS - layer)) / LAYERS;
        path.style.strokeDasharray = `${dash} ${length + 88}`;
        const shift = (offset: number) => -(offset - dash / 2);
        const limit = length + RAIL / 2;
        this.animations.push(
          path.animate(
            [
              { strokeDashoffset: shift(hop.back ? limit : -22), opacity: 1 },
              { strokeDashoffset: shift(hop.back ? -22 : limit), opacity: 1 },
            ],
            { duration, delay: elapsed, easing: "cubic-bezier(0.45, 0, 0.3, 1)", fill: "both" },
          ),
        );
      });
      elapsed += duration - 80;
    });
    const last = this.animations[this.animations.length - 1];
    if (failed || !last) {
      this.arrive.emit();
      this.done.emit();
      return;
    }
    this.timer = window.setTimeout(() => this.arrive.emit(), Math.max(0, elapsed + 80 - 120));
    last.onfinish = () => this.done.emit();
  }
}

/* --------------------------------------------------------- project picker */

@Component({
  selector: "dz-acrc-projects",
  imports: [AccrIcon],
  styles: [HOST],
  template: `
    <div class="ui-acrc__proj">
      <button
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        [attr.aria-expanded]="open()"
        class="ui-acrc__proj-btn"
        [attr.aria-label]="'Project: ' + selected().name"
        (click)="toggle()"
        (keydown)="onKey($event)"
      >
        <dz-acrc-icon name="folder" />
        <span class="ui-acrc__proj-name" dir="auto">{{ selected().name }}</span>
        <dz-acrc-icon name="chevron" />
      </button>
      @if (open()) {
        <div class="ui-acrc__proj-menu" role="listbox" aria-label="Projects">
          @for (item of projects(); track item.id; let i = $index) {
            <div
              role="option"
              class="ui-acrc__proj-item"
              tabindex="-1"
              [attr.aria-selected]="item.id === selectedId()"
              [attr.data-highlight]="i === highlight() ? '' : null"
              (click)="choose(item)"
            >
              <dz-acrc-icon name="folder" />
              <span class="ui-acrc__proj-label" dir="auto" [attr.title]="item.name">{{
                item.name
              }}</span>
              @if (item.attention) {
                <span class="ui-acrc__proj-meta" data-wait="">{{ item.attention }} needs you</span>
              } @else if (item.working) {
                <span class="ui-acrc__proj-meta">{{ item.working }} working</span>
              }
              <span class="ui-acrc__proj-check">
                @if (item.id === selectedId()) {
                  <dz-acrc-icon name="check" />
                }
              </span>
            </div>
          }
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AccrProjects {
  readonly projects = input.required<TeamProject[]>();
  readonly value = input<string>();
  readonly picked = output<string>();

  protected readonly open = signal(false);
  protected readonly highlight = signal(0);
  protected readonly selected = computed(
    () => this.projects().find((item) => item.id === this.value()) ?? this.projects()[0]!,
  );
  protected readonly selectedId = computed(() => this.selected().id);

  protected toggle(): void {
    if (this.open()) {
      this.open.set(false);
      return;
    }
    const at = this.projects().findIndex((item) => item.id === this.selectedId());
    this.highlight.set(Math.max(0, at));
    this.open.set(true);
  }

  protected choose(item: TeamProject): void {
    this.open.set(false);
    this.highlight.set(0);
    if (item.id !== this.selectedId()) this.picked.emit(item.id);
  }

  protected onKey(event: KeyboardEvent): void {
    const items = this.projects();
    if (!this.open()) {
      if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        this.toggle();
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      event.preventDefault();
      this.highlight.update((at) => Math.min(items.length - 1, at + 1));
      return;
    }
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      event.preventDefault();
      this.highlight.update((at) => Math.max(0, at - 1));
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const item = items[this.highlight()];
      if (item) this.choose(item);
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      this.open.set(false);
    }
  }
}

/* ------------------------------------------------------------ details panel */

interface SteerEvent {
  action: TeamSteerAction;
  message?: string;
}

interface PanelAction {
  action: TeamSteerAction;
  label: string;
  primary: boolean;
}

@Component({
  selector: "dz-acrc-panel",
  imports: [NgTemplateOutlet, UiPopover, UiPopoverContent, AccrIcon],
  styles: [HOST],
  template: `
    <div uiPopover [open]="true" (openChange)="onOpenChange($event)" style="display: contents">
      <div
        *uiPopoverContent="{ inline: true }"
        #panel
        class="ui-acrc__panel"
        role="dialog"
        [attr.aria-label]="agent().name + ' – details'"
        [attr.data-up]="at()?.up ? '' : null"
        [attr.style]="panelStyle()"
      >
        <div class="ui-acrc__panel-head">
          <span class="ui-acrc__panel-name" dir="auto">{{ agent().name }}</span>
          <button
            type="button"
            class="ui-acrc__panel-close"
            aria-label="Close"
            (click)="close.emit()"
          >
            <dz-acrc-icon name="close" />
          </button>
        </div>
        @if (agent().task) {
          <p class="ui-acrc__panel-task" dir="auto" [attr.title]="agent().task">
            {{ agent().task }}
          </p>
        }
        @if (agent().model) {
          <div class="ui-acrc__panel-tools">
            <span class="ui-acrc__chip" [attr.title]="agent().model">
              @if (agent().modelLogo) {
                <span class="ui-acrc__chip-logo" aria-hidden="true">
                  <ng-container *ngTemplateOutlet="agent().modelLogo!" />
                </span>
              }
              <span dir="auto">{{ agent().model }}</span>
            </span>
          </div>
        }
        @if (elapsed() || cost() !== undefined || agent().context !== undefined) {
          <dl class="ui-acrc__usage">
            @if (elapsed(); as time) {
              <div>
                <dt>{{ running() ? "Running" : "Time" }}</dt>
                <dd>{{ time }}</dd>
              </div>
            }
            @if (cost() !== undefined) {
              <div>
                <dt>Cost</dt>
                <dd>{{ renderCost()(cost()!) }}</dd>
              </div>
            }
            @if (agent().context !== undefined) {
              <div>
                <dt>Tokens</dt>
                <dd>
                  {{ agent().contextLimit ? formatTokens(usedTokens(agent())) : pct() + "%" }}
                </dd>
              </div>
            }
          </dl>
        }
        @if (tools().length > 0) {
          <div class="ui-acrc__panel-tools">
            @for (tool of tools(); track tool.name) {
              <span class="ui-acrc__chip">
                <span class="ui-acrc__chip-logo" aria-hidden="true">
                  @if (tool.logo) {
                    <ng-container *ngTemplateOutlet="tool.logo!" />
                  }
                </span>
                <span dir="auto">{{ tool.name }}</span>
              </span>
            }
          </div>
        }
        @if (agent().last; as last) {
          <p class="ui-acrc__panel-last" dir="auto">
            <dz-acrc-icon name="arrow" [size]="11" />
            <span
              ><b>{{ last.from }}</b> {{ last.text }}</span
            >
          </p>
        }
        @if (compose()) {
          <form class="ui-acrc__say" (submit)="submit($event)">
            <input
              #say
              class="ui-acrc__say-input"
              [value]="draft()"
              [attr.placeholder]="'Tell ' + agent().name + '…'"
              [attr.aria-label]="'Message to ' + agent().name"
              (input)="draft.set($any($event.target).value)"
              (keydown)="onSayKeydown($event)"
            />
            <button
              type="submit"
              class="ui-acrc__btn"
              data-primary=""
              data-icon=""
              aria-label="Send"
              [disabled]="!draft().trim()"
            >
              <dz-acrc-icon name="send" />
            </button>
          </form>
        } @else {
          <div class="ui-acrc__acts">
            <button type="button" class="ui-acrc__btn" (click)="compose.set(true)">Message</button>
            @for (action of actions(); track action.action) {
              <button
                type="button"
                class="ui-acrc__btn"
                [attr.data-primary]="action.primary ? '' : null"
                (click)="steer.emit({ action: action.action })"
              >
                {{ action.label }}
              </button>
            }
          </div>
        }
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class AccrPanel {
  readonly agent = input.required<TeamAgent>();
  readonly color = input.required<string>();
  readonly anchor = input<string | null>(null);
  readonly resolveNode = input<(id: string) => HTMLElement | null>(() => null);
  readonly renderCost = input<(amount: number) => string>(formatMoney);
  readonly close = output<void>();
  readonly steer = output<SteerEvent>();

  private readonly panelRef = viewChild<ElementRef<HTMLElement>>("panel");
  private readonly sayRef = viewChild<ElementRef<HTMLInputElement>>("say");
  private readonly destroyRef = inject(DestroyRef);

  protected readonly at = signal<{ x: number; y: number; w: number; up: boolean } | null>(null);
  protected readonly compose = signal(false);
  protected readonly draft = signal("");
  private readonly tick = signal(Date.now());

  protected readonly pct = computed(() => flatPct(this.agent().context));
  protected readonly running = computed(() => {
    const agent = this.agent();
    return agent.started !== undefined && agent.ended === undefined && !resting(agent.status);
  });
  protected readonly cost = computed(() =>
    Number.isFinite(this.agent().cost) ? this.agent().cost : undefined,
  );
  protected readonly elapsed = computed(() => {
    const agent = this.agent();
    if (agent.started === undefined) return undefined;
    const end = agent.ended ?? (this.running() ? this.tick() : agent.started);
    return formatClock(end - agent.started);
  });
  protected readonly tools = computed(() => this.agent().tools ?? []);
  protected readonly actions = computed<PanelAction[]>(() => {
    const status = this.agent().status;
    if (status === "waiting") {
      return [
        { action: "decline", label: "Decline", primary: false },
        { action: "approve", label: "Approve", primary: true },
      ];
    }
    if (status === "active") {
      return [
        { action: "pause", label: "Pause", primary: false },
        { action: "stop", label: "Stop", primary: false },
      ];
    }
    if (status === "paused") {
      return [
        { action: "stop", label: "Stop", primary: false },
        { action: "resume", label: "Resume", primary: true },
      ];
    }
    if (status === "failed") return [{ action: "retry", label: "Retry", primary: true }];
    return [];
  });

  protected readonly panelStyle = computed(() =>
    cssText({
      left: this.at()?.x ?? 0,
      top: this.at()?.y ?? 0,
      width: this.at()?.w,
      visibility: this.at() ? undefined : "hidden",
      "--ui-acrc-c": this.color(),
    }),
  );

  constructor() {
    effect((onCleanup) => {
      if (!this.running()) return;
      const id = window.setInterval(() => this.tick.set(Date.now()), 1000);
      onCleanup(() => window.clearInterval(id));
    });
    effect(() => {
      if (!this.compose()) return;
      queueMicrotask(() => this.sayRef()?.nativeElement.focus());
    });
    afterRenderEffect(() => {
      if (this.panelRef()) this.place();
    });
    const onPlace = () => this.placeRef();
    window.addEventListener("resize", onPlace);
    window.addEventListener("scroll", onPlace, true);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener("resize", onPlace);
      window.removeEventListener("scroll", onPlace, true);
    });
  }

  private readonly placeRef = (): void => this.place();

  private place(): void {
    const el = this.panelRef()?.nativeElement;
    const anchor = this.anchor();
    const node = anchor ? this.resolveNode()(anchor) : null;
    if (!el || !node) return;
    if (typeof el.showPopover === "function") {
      try {
        if (!el.matches(":popover-open")) el.showPopover();
      } catch {
        // Already in the top layer.
      }
    } else {
      el.style.display = "grid";
    }
    const rect = node.getBoundingClientRect();
    const height = el.offsetHeight;
    const section = el.closest(".ui-acrc")?.getBoundingClientRect();
    const limitBottom = Math.min(
      window.innerHeight - 8,
      section ? section.bottom : Number.POSITIVE_INFINITY,
    );
    const limitTop = Math.max(8, section ? section.top : Number.NEGATIVE_INFINITY);
    const fitsBelow = rect.bottom + 6 + height <= limitBottom;
    const fitsAbove = rect.top - 6 - height >= limitTop;
    const up = !fitsBelow && (fitsAbove || rect.bottom + 6 + height > window.innerHeight - 8);
    const next = {
      x: Math.round(rect.left),
      y: Math.round(up ? rect.top - 6 - height : rect.bottom + 6),
      w: Math.round(rect.width),
      up,
    };
    const current = this.at();
    if (
      current &&
      current.x === next.x &&
      current.y === next.y &&
      current.w === next.w &&
      current.up === next.up
    ) {
      return;
    }
    this.at.set(next);
  }

  protected onOpenChange(open: boolean): void {
    if (!open) this.close.emit();
  }

  protected onSayKeydown(event: Event): void {
    const key = (event as KeyboardEvent).key;
    if (key !== "Escape") return;
    event.stopPropagation();
    this.compose.set(false);
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const text = this.draft().trim();
    if (!text) return;
    this.steer.emit({ action: "message", message: text });
    this.draft.set("");
    this.compose.set(false);
  }

  protected usedTokens = usedTokens;
  protected formatTokens = formatTokens;
}

/* ------------------------------------------------------------- main block */

interface LinkGeometry {
  id: string;
  d: string;
  dot: [number, number];
  rest: boolean;
  color: string | undefined;
}

interface Geometry {
  w: number;
  h: number;
  links: LinkGeometry[];
  sig: string;
}

const EMPTY_GEOMETRY: Geometry = { w: 0, h: 0, links: [], sig: "" };

interface Hop {
  id: string;
  back: boolean;
}

interface Flight {
  key: string;
  hops: Hop[];
  to: string;
}

interface Dot {
  at: [number, number];
  rest: boolean;
  color: string | undefined;
}

@Component({
  selector: "dz-agent-crew",
  imports: [
    NgTemplateOutlet,
    AccrMark,
    AccrStatus,
    AccrIcon,
    AccrGradientFloor,
    AccrRelayLight,
    AccrProjects,
    AccrPanel,
  ],
  styles: [HOST],
  template: `
    <ng-template #card let-agent="agent" let-depth="depth">
      <div
        class="ui-acrc__node"
        [attr.data-status]="agent.status"
        [attr.data-rest]="resting(agent.status) ? '' : null"
        [attr.data-small]="depth >= 2 ? '' : null"
        [attr.data-open]="isOpen(agent.id) ? '' : null"
        [attr.aria-expanded]="isOpen(agent.id)"
        aria-haspopup="dialog"
        [attr.tabindex]="isRoving(agent.id) ? 0 : -1"
        [attr.aria-label]="labelOf(agent)"
        [attr.style]="cardStyle(agent)"
        (click)="toggle(agent)"
        (focus)="onNodeFocus($event, agent)"
        (keydown)="onNodeKeyDown($event, agent)"
      >
        @if (landingFor(agent.id); as landing) {
          <span
            dzAccrGradientFloor
            [side]="landing.side"
            class="ui-acrc__got"
            [attr.data-side]="landing.side"
            aria-hidden="true"
          >
            <span class="ui-acrc__floor">
              <span class="ui-acrc__floor-turn">
                <span class="ui-acrc__floor-rise">
                  <span class="ui-acrc__gf ui-acrc__gf--color">
                    <span class="ui-acrc__gf-bleed">
                      <svg viewBox="0 0 3447.1 1514.1" preserveAspectRatio="none">
                        <defs>
                          <linearGradient
                            x1="1723.8"
                            y1="423.3"
                            x2="1723.8"
                            y2="894.3"
                            gradientUnits="userSpaceOnUse"
                          >
                            <stop style="stop-color: var(--ui-acrc-floor-1)" />
                            <stop offset="0.302885" style="stop-color: var(--ui-acrc-floor-2)" />
                            <stop offset="0.673077" style="stop-color: var(--ui-acrc-floor-3)" />
                          </linearGradient>
                        </defs>
                        <path [attr.d]="floorBig" />
                      </svg>
                    </span>
                  </span>
                  <span class="ui-acrc__gf ui-acrc__gf--light">
                    <span class="ui-acrc__gf-bleed">
                      <svg viewBox="0 0 2904.96 1275.97" preserveAspectRatio="none">
                        <path [attr.d]="floorSmall" fill="#fff" fillOpacity="0.8" />
                      </svg>
                    </span>
                  </span>
                </span>
              </span>
            </span>
          </span>
        }
        <div class="ui-acrc__top">
          <span class="ui-acrc__avatar" aria-hidden="true">
            @if (agent.logo) {
              <ng-container *ngTemplateOutlet="agent.logo!" />
            } @else {
              <dz-acrc-mark [id]="agent.id" [busy]="agent.status === 'active'" />
            }
          </span>
          <span class="ui-acrc__who">
            <span class="ui-acrc__name" dir="auto" [attr.title]="agent.name">{{ agent.name }}</span>
            @if (agent.model && depth < 2) {
              <span class="ui-acrc__model" [attr.title]="agent.model">{{ agent.model }}</span>
            }
          </span>
          <span
            class="ui-acrc__status"
            [attr.data-status]="agent.status"
            [attr.data-icon]="depth >= 2 ? '' : null"
            [attr.title]="depth >= 2 ? statusLabel(agent.status) : null"
          >
            <dz-acrc-status [status]="agent.status" />
            @if (depth < 2) {
              {{ statusLabel(agent.status) }}
            }
          </span>
        </div>
        <p
          class="ui-acrc__act"
          dir="auto"
          [attr.data-live]="agent.status === 'active' ? '' : null"
          [attr.title]="agent.activity"
        >
          {{ agent.activity || "\\u00a0" }}
        </p>
        @if (agent.context !== undefined) {
          <div class="ui-acrc__ctx" [attr.data-tone]="toneOf(agent)">
            <span class="ui-acrc__meter" aria-hidden="true">
              <i [attr.style]="meterStyle(agent)"></i>
            </span>
            <span class="ui-acrc__num">{{ contextText(agent) }}</span>
          </div>
        }
        @if (depth < 2 && (toolsOf(agent).length > 0 || agent.last)) {
          <div class="ui-acrc__foot">
            @if (toolsOf(agent).length > 0) {
              <span class="ui-acrc__tools" aria-hidden="true">
                @for (tool of shownTools(agent); track $index) {
                  <span class="ui-acrc__tool">
                    @if (tool.logo) {
                      <ng-container *ngTemplateOutlet="tool.logo!" />
                    }
                  </span>
                }
                @if (moreTools(agent) > 0) {
                  <span class="ui-acrc__tool ui-acrc__tool--more">+{{ moreTools(agent) }}</span>
                }
              </span>
            }
            @if (agent.last; as last) {
              <span class="ui-acrc__last" dir="auto" [attr.title]="last.from + ': ' + last.text">
                <dz-acrc-icon name="arrow" [size]="11" />
                <b>{{ last.from }}</b><span>{{ last.text }}</span>
              </span>
            }
          </div>
        }
      </div>
    </ng-template>

    <ng-template #hang let-agent="agent" let-depth="depth">
      <div
        class="ui-acrc__hang"
        role="treeitem"
        [attr.aria-label]="agent.name"
        [attr.style]="depth === 1 ? hangStyle(agent) : null"
      >
        <ng-container *ngTemplateOutlet="card; context: { agent: agent, depth: depth }" />
        @if (childrenOf(agent).length > 0) {
          <div class="ui-acrc__below" role="group">
            @for (child of childrenOf(agent); track child.id) {
              <ng-container *ngTemplateOutlet="hang; context: { agent: child, depth: depth + 1 }" />
            }
          </div>
        }
      </div>
    </ng-template>

    <section
      [attr.class]="rootClass()"
      [attr.data-wide]="wide() ? '' : null"
      [attr.aria-label]="heading()"
    >
      <header class="ui-acrc__bar">
        @if (projects().length > 0) {
          <dz-acrc-projects
            [projects]="projects()"
            [value]="project() ?? projects()[0]?.id"
            (picked)="onProjectChange.emit($event)"
          />
        } @else {
          <span class="ui-acrc__title" dir="auto" [attr.title]="heading()">{{ heading() }}</span>
        }
        <span class="ui-acrc__sum">
          @if (counts().working > 0) {
            <span class="ui-acrc__sum-run">{{ counts().working }} working</span>
          }
          @if (counts().needs > 0) {
            <span class="ui-acrc__sum-wait">{{ counts().needs }} needs you</span>
          }
          <span>{{ counts().total === 1 ? "1 agent" : counts().total + " agents" }}</span>
        </span>
      </header>
      <div #tree class="ui-acrc__tree" role="tree" [attr.aria-label]="heading()">
        <svg
          class="ui-acrc__links"
          [attr.width]="geometry().w"
          [attr.height]="geometry().h"
          aria-hidden="true"
        >
          @for (link of geometry().links; track link.id) {
            <path
              [attr.d]="link.d"
              [attr.pathLength]="1"
              class="ui-acrc__link"
              [attr.data-rest]="link.rest ? '' : null"
              [attr.style]="linkStyle(link.color)"
            />
          }
          @for (flight of flights(); track flight.key) {
            <g
              class="ui-acrc__light"
              dzAccrRelayLight
              [hops]="hopPaths(flight)"
              (arrive)="arrive(flight)"
              (done)="finish(flight)"
            >
              @for (hop of hopPaths(flight); track $index) {
                @if (hop.d) {
                  @for (layer of layers; track $index) {
                    <path [attr.d]="hop.d" [attr.style]="linkStyle(hop.color)" />
                  }
                }
              }
            </g>
          }
        </svg>
        <svg
          class="ui-acrc__links ui-acrc__dots"
          [attr.width]="geometry().w"
          [attr.height]="geometry().h"
          aria-hidden="true"
        >
          @for (dot of dots(); track dot.at[0] + "," + dot.at[1]) {
            <circle
              [attr.cx]="dot.at[0]"
              [attr.cy]="dot.at[1]"
              r="3"
              class="ui-acrc__dot"
              [attr.data-rest]="dot.rest ? '' : null"
              [attr.style]="linkStyle(dot.color)"
            />
          }
        </svg>
        <div class="ui-acrc__root" role="treeitem" [attr.aria-label]="root().name">
          <ng-container *ngTemplateOutlet="card; context: { agent: root(), depth: 0 }" />
        </div>
        @if (childrenOf(root()).length > 0) {
          <div class="ui-acrc__level" role="group">
            @for (child of childrenOf(root()); track child.id) {
              <ng-container *ngTemplateOutlet="hang; context: { agent: child, depth: 1 }" />
            }
          </div>
        }
        @if (openAgent(); as agent) {
          <dz-acrc-panel
            [agent]="agent"
            [color]="colorOf(agent.id)"
            [anchor]="open()"
            [resolveNode]="resolveNodeFn"
            [renderCost]="renderCost()"
            (close)="closePanel()"
            (steer)="steerFromPanel($event)"
          />
        }
      </div>
      <div class="ui-acrc__sr" aria-live="polite">{{ announcement() }}</div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentCrew {
  readonly root = input.required<TeamAgent>();
  readonly relays = input<TeamRelay[]>(NO_RELAYS);
  readonly title = input("Agents");
  readonly projects = input<TeamProject[]>(NO_PROJECTS);
  readonly project = input<string>();
  readonly onProjectChange = output<string>();
  readonly onSteer = output<{ agent: TeamAgent; action: TeamSteerAction; message?: string }>();
  readonly onSelect = output<TeamAgent>();
  readonly renderCost = input<(amount: number) => string>(formatMoney);
  readonly className = input("");

  private readonly treeRef = viewChild<ElementRef<HTMLElement>>("tree");

  protected readonly open = signal<string | null>(null);
  protected readonly roving = signal<string | null>(null);
  protected readonly geometry = signal<Geometry>(EMPTY_GEOMETRY);
  protected readonly metrics = signal<{ w: number; card: number; indent: number } | null>(null);
  protected readonly flights = signal<Flight[]>([]);
  protected readonly landings = signal<
    Record<string, { n: number; side: "top" | "left" | "bottom" }>
  >({});
  protected readonly announcement = signal("");
  protected readonly floorBig = FLOOR_BIG_PATH;
  protected readonly floorSmall = FLOOR_SMALL_PATH;
  protected readonly layers = Array.from({ length: LAYERS }, (_, index) => index);

  private readonly nodes = new Map<string, HTMLElement>();
  private seen: Set<string> | null = null;
  private seenProject: string | undefined;

  protected readonly info = computed(() => {
    const color = new Map<string, string>();
    const parent = new Map<string, string>();
    const name = new Map<string, string>();
    const byId = new Map<string, TeamAgent>();
    const assign = (agent: TeamAgent, hue: string, up: string | undefined) => {
      color.set(agent.id, hue);
      name.set(agent.id, agent.name);
      byId.set(agent.id, agent);
      if (up !== undefined) parent.set(agent.id, up);
      for (const child of agent.children ?? []) assign(child, hue, agent.id);
    };
    const root = this.root();
    assign(root, LEAD, undefined);
    (root.children ?? []).forEach((child, index) => {
      assign(child, PALETTE[index % PALETTE.length] ?? LEAD, root.id);
    });
    return { color, parent, name, byId };
  });

  protected readonly flat = computed(() => flatten(this.root()));
  protected readonly rovingId = computed(() => {
    const current = this.roving();
    return current && this.flat().some((agent) => agent.id === current) ? current : this.root().id;
  });
  protected readonly counts = computed(() => {
    let working = 0;
    let needs = 0;
    for (const agent of this.flat()) {
      if (agent.status === "active") working += 1;
      if (agent.status === "waiting") needs += 1;
    }
    return { working, needs, total: this.flat().length };
  });
  protected readonly wide = computed(() => {
    const metrics = this.metrics();
    return (
      !metrics ||
      metrics.w >= requiredWidth(this.root().children ?? [], metrics.card, metrics.indent)
    );
  });
  protected readonly heading = computed(() => this.title() || "Agents");
  protected readonly openAgent = computed(() => {
    const id = this.open();
    return id ? this.info().byId.get(id) : undefined;
  });
  protected readonly rootClass = computed(() => cn("ui-acrc", this.className()));
  protected readonly resolveNodeFn = (id: string): HTMLElement | null => {
    const index = this.flat().findIndex((agent) => agent.id === id);
    if (index < 0) return null;
    const tree = this.treeRef()?.nativeElement;
    return tree?.querySelectorAll<HTMLElement>(".ui-acrc__node")[index] ?? null;
  };

  constructor() {
    afterNextRender(() => {
      const tree = this.treeRef()?.nativeElement;
      if (!tree) return;
      this.measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(() => this.onResize());
      observer.observe(tree);
      this.destroyRef.onDestroy(() => observer.disconnect());
      void document.fonts?.ready.then(() => this.measure());
    });
    afterRenderEffect(() => {
      if (this.treeRef()) this.measure();
    });

    effect(() => {
      // A new project has no open window.
      this.project();
      this.open.set(null);
    });

    effect(() => {
      const relays = this.relays();
      const project = this.project();
      const info = this.info();
      const rootId = this.root().id;
      const reduce =
        typeof window === "undefined"
          ? false
          : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!this.seen || this.seenProject !== project) {
        this.seenProject = project;
        this.seen = new Set(relays.map((relay) => relay.id));
        this.flights.set([]);
        this.landings.set({});
        return;
      }
      const fresh = relays.filter((relay) => !this.seen?.has(relay.id));
      if (fresh.length === 0) return;
      for (const relay of fresh) this.seen.add(relay.id);
      const chainOf = (id: string) => {
        const path = [id];
        let cursor = info.parent.get(id);
        while (cursor) {
          path.push(cursor);
          cursor = info.parent.get(cursor);
        }
        return path;
      };
      const next: Flight[] = [];
      for (const relay of fresh) {
        if (!info.byId.has(relay.from) || !info.byId.has(relay.to)) continue;
        const fromChain = chainOf(relay.from);
        const toChain = chainOf(relay.to);
        const common = fromChain.find((id) => toChain.includes(id)) ?? rootId;
        const hops: Hop[] = [];
        for (let index = 0; fromChain[index] !== common; index += 1) {
          hops.push({ id: `${fromChain[index + 1]}>${fromChain[index]}`, back: true });
        }
        const forward = toChain.slice(0, toChain.indexOf(common)).reverse();
        let cursor = common;
        for (const id of forward) {
          hops.push({ id: `${cursor}>${id}`, back: false });
          cursor = id;
        }
        next.push({ key: relay.id, hops, to: relay.to });
      }
      if (next.length === 0) return;
      const last = fresh[fresh.length - 1];
      if (!last) return;
      this.announcement.set(
        `${info.name.get(last.from) ?? last.from} handed to ${info.name.get(last.to) ?? last.to}${
          last.label ? `: ${last.label}` : ""
        }`,
      );
      if (reduce) {
        this.landings.update((current) => {
          const lands = { ...current };
          for (const flight of next) {
            const previous = lands[flight.to];
            lands[flight.to] = { n: (previous?.n ?? 0) + 1, side: "bottom" };
          }
          return lands;
        });
        return;
      }
      this.flights.update((current) => [...current, ...next]);
    });
  }

  private readonly destroyRef = inject(DestroyRef);

  private onResize(): void {
    const tree = this.treeRef()?.nativeElement;
    if (!tree) return;
    const style = getComputedStyle(tree);
    const next = {
      w: tree.offsetWidth,
      card: parseFloat(style.getPropertyValue("--ui-acrc-card-w")) || 208,
      indent: parseFloat(style.getPropertyValue("--ui-acrc-indent")) || 28,
    };
    const current = this.metrics();
    if (
      current &&
      current.w === next.w &&
      current.card === next.card &&
      current.indent === next.indent
    ) {
      this.measure();
      return;
    }
    this.metrics.set(next);
    this.measure();
  }

  private measure(): void {
    const tree = this.treeRef()?.nativeElement;
    if (!tree) return;
    const box = tree.getBoundingClientRect();
    const scale = tree.offsetWidth ? box.width / tree.offsetWidth : 1;
    const rectOf = (el: Element) => {
      const rect = el.getBoundingClientRect();
      return {
        x: (rect.left - box.left) / scale,
        y: (rect.top - box.top) / scale,
        w: rect.width / scale,
        h: rect.height / scale,
      };
    };
    const list = tree.querySelectorAll<HTMLElement>(".ui-acrc__node");
    const flat = this.flat();
    this.nodes.clear();
    list.forEach((element, index) => {
      const agent = flat[index];
      if (agent) this.nodes.set(agent.id, element);
    });

    const links: LinkGeometry[] = [];
    const level = tree.querySelector(":scope > .ui-acrc__level");
    const levelY = level ? rectOf(level).y : null;
    const wide = this.wide();
    const colorOf = this.info().color;
    const walk = (agent: TeamAgent, depth: number) => {
      const parentEl = this.nodes.get(agent.id);
      for (const child of agent.children ?? []) {
        const childEl = this.nodes.get(child.id);
        if (parentEl && childEl) {
          const parentBox = rectOf(parentEl);
          const childBox = rectOf(childEl);
          if (wide && depth === 0) {
            const center = parentBox.x + parentBox.w / 2;
            const bottom = parentBox.y + parentBox.h;
            const targetX = childBox.x + childBox.w / 2;
            const targetY = childBox.y;
            const mid = Math.round(bottom + ((levelY ?? targetY) - bottom) / 2);
            const delta = targetX - center;
            const direction = Math.sign(delta);
            const radiusIn = Math.max(0, Math.min(8, Math.abs(delta) / 2, (targetY - mid) / 2));
            const radiusOut = Math.max(
              0,
              Math.min(8, Math.abs(delta) / 2 - radiusIn, (mid - bottom) / 2),
            );
            const d =
              Math.abs(delta) < 12
                ? `M${center} ${bottom}V${targetY}`
                : `M${center} ${bottom}V${mid - radiusOut}Q${center} ${mid} ${center + direction * radiusOut} ${mid}H${targetX - direction * radiusIn}Q${targetX} ${mid} ${targetX} ${mid + radiusIn}V${targetY}`;
            links.push({
              id: `${agent.id}>${child.id}`,
              d,
              dot: [center, bottom],
              rest: resting(child.status),
              color: colorOf.get(agent.id),
            });
          } else {
            const sourceX = parentBox.x + 21;
            const sourceY = parentBox.y + parentBox.h;
            const targetX = childBox.x;
            const targetY = childBox.y + 21;
            const radius = Math.max(
              0,
              Math.min(8, (targetX - sourceX) / 2, (targetY - sourceY) / 2),
            );
            const d =
              targetX - sourceX < 2
                ? `M${sourceX} ${sourceY}V${childBox.y}`
                : `M${sourceX} ${sourceY}V${targetY - radius}Q${sourceX} ${targetY} ${sourceX + radius} ${targetY}H${targetX}`;
            links.push({
              id: `${agent.id}>${child.id}`,
              d,
              dot: [sourceX, sourceY],
              rest: resting(child.status),
              color: colorOf.get(agent.id),
            });
          }
        }
        walk(child, depth + 1);
      }
    };
    walk(this.root(), 0);

    const boxes = [...this.nodes.values()].map(rectOf);
    const w = Math.ceil(Math.max(tree.clientWidth, ...boxes.map((entry) => entry.x + entry.w)));
    const h = Math.ceil(Math.max(tree.clientHeight, ...boxes.map((entry) => entry.y + entry.h)));
    const sig = JSON.stringify([links, w, h]);
    const current = this.geometry();
    if (current.sig !== sig) this.geometry.set({ w, h, links, sig });
  }

  protected resting = resting;
  protected childrenOf(agent: TeamAgent): TeamAgent[] {
    return agent.children ?? [];
  }
  protected statusLabel(status: TeamStatus): string {
    return STATUS_LABEL[status];
  }
  protected labelOf(agent: TeamAgent): string {
    const pct = flatPct(agent.context);
    return `${agent.name}: ${STATUS_LABEL[agent.status]}${
      agent.activity ? `, ${agent.activity}` : ""
    }${agent.context === undefined ? "" : `, context ${pct}%`}`;
  }
  protected toneOf(agent: TeamAgent): string | null {
    const pct = flatPct(agent.context);
    return pct >= 95 ? "red" : pct >= 80 ? "orange" : null;
  }
  protected meterStyle(agent: TeamAgent): string {
    return `width: ${flatPct(agent.context)}%;`;
  }
  protected contextText(agent: TeamAgent): string {
    return agent.contextLimit
      ? `${formatTokens(usedTokens(agent))} / ${formatTokens(agent.contextLimit)}`
      : `${flatPct(agent.context)}%`;
  }
  protected toolsOf(agent: TeamAgent): TeamTool[] {
    return agent.tools ?? [];
  }
  protected shownTools(agent: TeamAgent): TeamTool[] {
    const tools = this.toolsOf(agent);
    return tools.length > 4 ? tools.slice(0, 3) : tools;
  }
  protected moreTools(agent: TeamAgent): number {
    return this.toolsOf(agent).length - this.shownTools(agent).length;
  }
  protected cardStyle(agent: TeamAgent): string {
    return cssText({ "--ui-acrc-c": this.colorOf(agent.id) });
  }
  protected hangStyle(agent: TeamAgent): string {
    return cssText({ "--ui-acrc-col": Math.max(1, depthBelow(agent)) });
  }
  protected linkStyle(color: string | undefined): string {
    return cssText({ "--ui-acrc-lc": color });
  }
  protected colorOf(id: string): string {
    return this.info().color.get(id) ?? LEAD;
  }
  protected isOpen(id: string): boolean {
    return this.open() === id;
  }
  protected isRoving(id: string): boolean {
    return this.rovingId() === id;
  }
  protected landingFor(id: string): { n: number; side: "top" | "left" | "bottom" } | undefined {
    return this.landings()[id];
  }

  protected hopPaths(flight: Flight): PathHop[] {
    const links = new Map(this.geometry().links.map((link) => [link.id, link]));
    return flight.hops.map((hop) => ({
      d: links.get(hop.id)?.d,
      back: hop.back,
      color: links.get(hop.id)?.color,
    }));
  }

  protected dots(): Dot[] {
    const dots = new Map<string, Dot>();
    for (const link of this.geometry().links) {
      const key = link.dot.join(",");
      const previous = dots.get(key);
      dots.set(key, {
        at: link.dot,
        rest: previous ? previous.rest && link.rest : link.rest,
        color: link.color,
      });
    }
    return [...dots.values()];
  }

  protected toggle(agent: TeamAgent): void {
    this.onSelect.emit(agent);
    this.open.update((current) => (current === agent.id ? null : agent.id));
  }

  protected closePanel(): void {
    const id = this.open();
    this.open.set(null);
    if (id) queueMicrotask(() => this.resolveNodeFn(id)?.focus());
  }

  protected onNodeFocus(event: Event, agent: TeamAgent): void {
    if (event.target !== event.currentTarget) return;
    this.roving.set(agent.id);
  }

  protected onNodeKeyDown(event: KeyboardEvent, agent: TeamAgent): void {
    if (event.target !== event.currentTarget) return;
    const flat = this.flat();
    const index = flat.findIndex((item) => item.id === agent.id);
    if (event.key === "ArrowRight" || event.key === "ArrowDown") this.focusIndex(index + 1);
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") this.focusIndex(index - 1);
    else if (event.key === "Home") this.focusIndex(0);
    else if (event.key === "End") this.focusIndex(flat.length - 1);
    else if (event.key === "Enter" || event.key === " ") this.toggle(agent);
    else if (event.key === "Escape" && this.open()) this.closePanel();
    else return;
    event.preventDefault();
  }

  protected focusIndex(index: number): void {
    const flat = this.flat();
    if (flat.length === 0) return;
    const target = flat[((index % flat.length) + flat.length) % flat.length];
    if (!target) return;
    this.roving.set(target.id);
    this.resolveNodeFn(target.id)?.focus();
  }

  protected arrive(flight: Flight): void {
    const side = this.sideOf(flight);
    this.landings.update((current) => {
      const previous = current[flight.to];
      return {
        ...current,
        [flight.to]: { n: (previous?.n ?? 0) + 1, side },
      };
    });
  }

  protected finish(flight: Flight): void {
    this.flights.update((current) => current.filter((item) => item.key !== flight.key));
  }

  private sideOf(flight: Flight): "top" | "left" | "bottom" {
    const last = flight.hops[flight.hops.length - 1];
    if (!last || last.back) return "bottom";
    const source = last.id.split(">")[0];
    return this.wide() && source === this.root().id ? "top" : "left";
  }

  protected steerFromPanel(event: SteerEvent): void {
    const agent = this.openAgent();
    if (!agent) return;
    this.onSteer.emit({ agent, action: event.action, message: event.message });
    this.announcement.set(
      `${STEER_ANNOUNCE[event.action]} ${agent.name}${event.message ? `: ${event.message}` : ""}`,
    );
  }
}
