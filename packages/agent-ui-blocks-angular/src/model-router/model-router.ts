import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  TemplateRef,
  afterNextRender,
  afterRenderEffect,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
  viewChildren,
} from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Switch } from "@danzatsu/agent-ui-angular/switch";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import "@danzatsu/agent-ui-core/css/model-router/model-router.css";

export interface RouterModel {
  id: string;
  name: string;
  provider?: string;
  logo?: TemplateRef<unknown>;
  color?: string;
  p95: number;
  cost: number;
}

export interface RouterStrategy {
  id: string;
  label: string;
  shares: Record<string, number>;
}

export interface RouterPolicy {
  strategy: string;
  fallback: { enabled: boolean; from: string; to: string };
}

export interface ModelRouterProps {
  models: RouterModel[];
  strategies: RouterStrategy[];
  live: RouterPolicy;
  version?: number;
  environment?: string;
  onDeploy?: (policy: RouterPolicy) => void | Promise<void>;
  onChange?: (policy: RouterPolicy) => void;
  title?: string;
  className?: string;
}

const COLORS = [
  "var(--dz-red, #f04438)",
  "var(--dz-amber, #e8b000)",
  "var(--dz-green, #5fc88a)",
  "var(--dz-blue, #0190fe)",
];

const ROW = 30;
const FIRST = 15;
const LABEL = 22;
const SLACK = 34;
const STREAKS = 12;

const CHEVRON_PATH = "M6 9l6 6 6-6";
const CHECK_PATH = "M5 12.5l4.5 4.5L19 7";
const ARROW_PATH = "M4 12h16M14 6l6 6-6 6";
const SPINNER_PATH = "M12 3a9 9 0 0 1 9 9";

function moneyOf(cost: number): string {
  return `$${cost >= 1 ? cost.toFixed(2) : cost >= 0.1 ? cost.toFixed(3) : cost.toFixed(4)}`;
}

function secondsOf(p95: number): string {
  return `${p95.toFixed(2)} s`;
}

function rounding(values: number[]): number[] {
  const total = values.reduce((sum, value) => sum + value, 0);
  if (total <= 0) return values.map(() => 0);
  const raw = values.map((value) => (value / total) * 100);
  const rounded = raw.map((value) => Math.round(value));
  const drift = 100 - rounded.reduce((sum, value) => sum + value, 0);
  if (drift !== 0 && rounded.length > 0) {
    const index = raw.reduce((best, value, at) => (value < raw[best]! ? at : best), 0);
    rounded[index] = rounded[index]! + drift;
  }
  return rounded;
}

function pathOf(ground: number, lane: number, width: number): string {
  const stem = width * 0.1577;
  const bend = width * 0.3018;
  const end = width * 0.5811;
  return `M4 ${ground}H${stem}C${stem + (bend - stem) * 0.55} ${ground} ${stem + (bend - stem) * 0.45} ${lane} ${bend} ${lane}H${end}`;
}

function calmMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

interface RollItem {
  text: string;
  k: number;
  out: boolean;
}

@Component({
  selector: "dz-mrc-roll",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span class="ui-mrc__roll">
      @for (item of items(); track item.k) {
        <span
          [attr.data-out]="item.out ? '' : null"
          [attr.data-in]="item.k > 0 && !item.out ? '' : null"
          [attr.aria-hidden]="item.out ? true : null"
          >{{ item.text }}</span
        >
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ModelRouterRoll {
  readonly text = input.required<string>();
  protected readonly items = signal<RollItem[]>([{ text: "", k: 0, out: false }]);

  private sequence = 0;
  private last: string | undefined;

  constructor() {
    effect(() => {
      const text = this.text();
      if (this.last === undefined) {
        this.last = text;
        this.items.set([{ text, k: 0, out: false }]);
        return;
      }
      if (text === this.last) return;
      this.last = text;
      const key = (this.sequence += 1);
      if (calmMotion()) {
        this.items.set([{ text, k: key, out: false }]);
        return;
      }
      this.items.update((list) => [
        ...list.filter((item) => !item.out).map((item) => ({ ...item, out: true })),
        { text, k: key, out: false },
      ]);
    });

    effect((onCleanup) => {
      if (!this.items().some((item) => item.out)) return;
      const timer = window.setTimeout(
        () => this.items.update((list) => list.filter((item) => !item.out)),
        460,
      );
      onCleanup(() => window.clearTimeout(timer));
    });
  }
}

interface RouteRow {
  index: number;
  model: RouterModel;
  color: string;
  lane: number;
  percent: number;
  d: string;
  strokeWidth: number;
  p95: string;
  cost: string;
  providerLabel: string;
  title: string;
}

interface StreakRow {
  model: RouterModel;
  color: string;
  d: string;
  layers: number[];
}

@Component({
  selector: "dz-model-router",
  imports: [ModelRouterRoll, Switch, NgTemplateOutlet],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <section [attr.class]="rootClass()" [attr.aria-label]="title()">
      <div class="ui-mrc__head">
        <b class="ui-mrc__title">{{ title() }}</b>
        @if (environment()) {
          <span class="ui-mrc__env" [attr.title]="'Live on ' + environment()">
            <i aria-hidden="true"></i>
            <span>{{ environment() }}</span>
          </span>
        }
      </div>
      @if (count() === 0) {
        <p class="ui-mrc__empty">No models to route to</p>
        <div class="ui-mrc__foot">
          <p class="ui-mrc__status" aria-live="polite">
            <i data-state="live" aria-hidden="true"></i>
            <span>{{
              "Policy v" + version() + (environment() ? " · Live on " + environment() : " · Live")
            }}</span>
          </p>
        </div>
      } @else {
        <div class="ui-mrc__summary">
          <div class="ui-mrc__cost">
            <p class="ui-mrc__label">
              Blended cost
              @if (!dirty()) {
                <span class="ui-mrc__quiet">Live policy</span>
              } @else if (delta() === 0) {
                <span class="ui-mrc__quiet">Same as live</span>
              } @else {
                <span class="ui-mrc__delta" [attr.data-up]="delta() > 0 ? '' : null">{{
                  (delta() > 0 ? "+" : "−") + absDelta() + "%"
                }}</span>
                vs live
              }
            </p>
            <p class="ui-mrc__price">
              <b><dz-mrc-roll [text]="moneyOf(blended())" /></b>
              <span>/ 1K tokens</span>
            </p>
          </div>
          <div class="ui-mrc__tabs" role="radiogroup" aria-label="Strategy">
            @for (entry of strategies(); track entry.id; let index = $index) {
              <button
                #tab
                type="button"
                role="radio"
                [attr.aria-checked]="entry.id === strategyState.value()"
                [attr.tabindex]="tabIndexFor(index)"
                class="ui-mrc__tab"
                (click)="edit({ strategy: entry.id, fallback: fallbackState.value() })"
                (keydown)="onTabKey($event, index)"
              >
                <span [attr.title]="entry.label">{{ entry.label }}</span>
              </button>
            }
          </div>
        </div>
        <div
          #flow
          class="ui-mrc__flow"
          [attr.style]="'height: ' + height() + 'px'"
          [attr.data-hover]="hover() !== null ? '' : null"
        >
          <svg
            #svg
            [attr.width]="width()"
            [attr.height]="height()"
            [attr.viewBox]="'0 0 ' + width() + ' ' + height()"
            aria-hidden="true"
          >
            @for (route of routes(); track route.model.id) {
              <g
                class="ui-mrc__route"
                [attr.style]="'--ui-mrc-c: ' + route.color"
                [attr.data-on]="hover() === route.index ? '' : null"
              >
                <path
                  [attr.d]="route.d"
                  class="ui-mrc__band"
                  [attr.style]="'stroke-width: ' + route.strokeWidth"
                ></path>
                <path [attr.d]="route.d" class="ui-mrc__line"></path>
                <circle
                  [attr.cx]="endX()"
                  [attr.cy]="route.lane"
                  r="3.5"
                  class="ui-mrc__end"
                ></circle>
              </g>
            }
            @for (streak of streaks(); track streak.model.id) {
              <g
                class="ui-mrc__streak"
                [attr.style]="'opacity: 0; stroke: ' + streak.color + '; color: ' + streak.color"
              >
                @for (layer of streak.layers; track layer) {
                  <path
                    [attr.d]="streak.d"
                    [attr.style]="'stroke-dasharray: ' + 3 * (layer + 1) + ', 328.563'"
                  ></path>
                }
              </g>
            }
            <circle cx="4" [attr.cy]="ground()" r="3.5" class="ui-mrc__port"></circle>
          </svg>
          <ul class="ui-mrc__ends" [attr.style]="'left: ' + (endX() + 10) + 'px'">
            @for (model of models(); track model.id; let index = $index) {
              <li
                [attr.style]="'top: ' + firstAt(index) + 'px'"
                [attr.data-on]="hover() === index ? '' : null"
              >
                <span
                  class="ui-mrc__logo"
                  style="grid-template-columns: 16px; grid-template-rows: 16px"
                >
                  <ng-container [ngTemplateOutlet]="model.logo ?? null" />
                </span>
                <span class="ui-mrc__end-name" dir="auto" [attr.title]="model.name">{{
                  model.name
                }}</span>
              </li>
            }
          </ul>
        </div>
        <table
          class="ui-mrc__routes"
          [attr.data-hover]="hover() !== null ? '' : null"
          (mouseleave)="hover.set(null)"
        >
          <thead>
            <tr>
              <th scope="col">Routes</th>
              <th scope="col">Share</th>
              <th scope="col" class="ui-mrc__lat">p95</th>
              <th scope="col">$ / 1K</th>
            </tr>
          </thead>
          <tbody>
            @for (row of routes(); track row.model.id) {
              <tr
                [attr.style]="'--ui-mrc-c: ' + row.color"
                [attr.data-on]="hover() === row.index ? '' : null"
                (mouseenter)="hover.set(row.index)"
              >
                <th scope="row" [attr.aria-label]="row.providerLabel">
                  <span class="ui-mrc__model">
                    <span
                      class="ui-mrc__logo"
                      style="grid-template-columns: 16px; grid-template-rows: 16px"
                    >
                      <ng-container [ngTemplateOutlet]="row.model.logo ?? null" />
                    </span>
                    <span class="ui-mrc__name" dir="auto" [attr.title]="row.title">{{
                      row.model.name
                    }}</span>
                  </span>
                </th>
                <td>
                  <span class="ui-mrc__share">
                    <span class="ui-mrc__bar" aria-hidden="true">
                      <i [attr.style]="'width: ' + row.percent + '%'"></i>
                    </span>
                    <dz-mrc-roll [text]="row.percent + '%'" />
                  </span>
                </td>
                <td class="ui-mrc__lat">{{ row.p95 }}</td>
                <td>{{ row.cost }}</td>
              </tr>
            }
          </tbody>
        </table>
        @if (models().length > 1) {
          <div
            class="ui-mrc__fallback"
            [attr.data-off]="!fallbackState.value().enabled ? '' : null"
          >
            <dz-switch
              [unstyled]="true"
              className="ui-mrc__switch"
              [aria-label]="'Fallback'"
              style="color-scheme: light"
              [checked]="fallbackState.value().enabled"
              (onCheckedChange)="onFallbackToggle($event)"
            >
              <i aria-hidden="true"></i>
            </dz-switch>
            <b>Fallback</b>
            <span class="ui-mrc__rule">
              <span class="ui-mrc__pick">
                <button
                  #fromPick
                  type="button"
                  class="ui-mrc__pick-btn"
                  [attr.aria-label]="'If this model fails: ' + (fromModel()?.name ?? '')"
                  aria-haspopup="menu"
                  [attr.aria-expanded]="menu() === 'from'"
                  [disabled]="!fallbackState.value().enabled || models().length < 2"
                  (click)="openPick('from', fromModel()?.id)"
                  (keydown)="onPickKey($event, 'from', fromModel()?.id)"
                >
                  <span
                    class="ui-mrc__pick-logo"
                    style="grid-template-columns: 16px; grid-template-rows: 16px"
                  >
                    <ng-container [ngTemplateOutlet]="fromModel()?.logo ?? null" />
                  </span>
                  <span class="ui-mrc__pick-name">{{ fromModel()?.name ?? "" }}</span>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path [attr.d]="chevronPath" />
                  </svg>
                </button>
                @if (menu() === "from") {
                  <ng-container
                    [ngTemplateOutlet]="pickMenu"
                    [ngTemplateOutletContext]="{ side: 'from', current: fromModel()?.id }"
                  />
                }
              </span>
              <span class="ui-mrc__arrow" aria-hidden="true">
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path [attr.d]="arrowPath" />
                </svg>
              </span>
              <span class="ui-mrc__pick">
                <button
                  #toPick
                  type="button"
                  class="ui-mrc__pick-btn"
                  [attr.aria-label]="'Retry on: ' + (toModel()?.name ?? '')"
                  aria-haspopup="menu"
                  [attr.aria-expanded]="menu() === 'to'"
                  [disabled]="!fallbackState.value().enabled || models().length < 2"
                  (click)="openPick('to', toModel()?.id)"
                  (keydown)="onPickKey($event, 'to', toModel()?.id)"
                >
                  <span
                    class="ui-mrc__pick-logo"
                    style="grid-template-columns: 16px; grid-template-rows: 16px"
                  >
                    <ng-container [ngTemplateOutlet]="toModel()?.logo ?? null" />
                  </span>
                  <span class="ui-mrc__pick-name">{{ toModel()?.name ?? "" }}</span>
                  <svg
                    width="12"
                    height="12"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path [attr.d]="chevronPath" />
                  </svg>
                </button>
                @if (menu() === "to") {
                  <ng-container
                    [ngTemplateOutlet]="pickMenu"
                    [ngTemplateOutletContext]="{ side: 'to', current: toModel()?.id }"
                  />
                }
              </span>
            </span>
          </div>
        }
        <div class="ui-mrc__foot">
          <p class="ui-mrc__status" aria-live="polite">
            <i
              [attr.data-state]="busy() ? 'busy' : dirty() ? 'dirty' : 'live'"
              aria-hidden="true"
            ></i>
            <span>{{ statusLabel() }}</span>
          </p>
          @if (dirty() && !busy()) {
            <button type="button" class="ui-mrc__ghost" (click)="revert()">Revert</button>
          }
          <button
            #deployButton
            type="button"
            class="ui-mrc__deploy"
            [attr.aria-disabled]="!dirty() || busy()"
            (click)="deploy()"
          >
            @if (busy()) {
              <svg
                class="ui-mrc__spinner"
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path [attr.d]="spinnerPath" />
              </svg>
              Deploying
            } @else if (deployed() && !dirty()) {
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path [attr.d]="checkPath" />
              </svg>
              Deployed
            } @else {
              Deploy policy
            }
          </button>
        </div>
      }
    </section>

    <ng-template #pickMenu let-side="side" let-current="current">
      <div
        class="ui-mrc__menu"
        role="menu"
        [attr.aria-label]="side === 'from' ? 'If this model fails' : 'Retry on'"
      >
        <span class="ui-mrc__menu-label">{{
          side === "from" ? "If this model fails" : "Retry on"
        }}</span>
        @for (model of models(); track model.id; let index = $index) {
          <button
            #item
            type="button"
            role="menuitemradio"
            [attr.aria-checked]="model.id === current"
            [attr.tabindex]="index === pickActive() ? 0 : -1"
            class="ui-mrc__item"
            (keydown)="onItemKey($event, index, side)"
            (click)="choose(side, model.id)"
            (pointermove)="pickActive.set(index)"
          >
            <span
              class="ui-mrc__logo"
              style="grid-template-columns: 16px; grid-template-rows: 16px"
            >
              <ng-container [ngTemplateOutlet]="model.logo ?? null" />
            </span>
            <span class="ui-mrc__item-name">{{ model.name }}</span>
            <em>{{ moneyOf(model.cost) }}</em>
            <span class="ui-mrc__item-check">
              @if (model.id === current) {
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path [attr.d]="checkPath" />
                </svg>
              }
            </span>
          </button>
        }
      </div>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelRouter {
  readonly models = input.required<RouterModel[]>();
  readonly strategies = input.required<RouterStrategy[]>();
  readonly live = input.required<RouterPolicy>();
  readonly version = input(1);
  readonly environment = input<string>();
  readonly onDeploy = input<((policy: RouterPolicy) => void | Promise<void>) | undefined>();
  readonly onChange = output<RouterPolicy>();
  readonly title = input("Model router");
  readonly className = input("");

  protected readonly chevronPath = CHEVRON_PATH;
  protected readonly checkPath = CHECK_PATH;
  protected readonly arrowPath = ARROW_PATH;
  protected readonly spinnerPath = SPINNER_PATH;

  protected readonly strategyState = useChange<string>(
    () => undefined,
    () => this.live().strategy,
  );
  protected readonly fallbackState = useChange<RouterPolicy["fallback"]>(
    () => undefined,
    () => this.live().fallback,
  );
  protected readonly deployedPolicy = useChange<RouterPolicy>(
    () => undefined,
    () => ({ strategy: this.live().strategy, fallback: this.live().fallback }),
  );

  protected readonly revision = signal<number | undefined>(undefined);
  protected readonly deployed = signal(false);
  protected readonly busy = signal(false);
  protected readonly hover = signal<number | null>(null);
  protected readonly menu = signal<"from" | "to" | null>(null);
  protected readonly pickActive = signal(0);
  protected readonly width = signal(444);

  private readonly flowRef = viewChild<ElementRef<HTMLElement>>("flow");
  private readonly svgRef = viewChild<ElementRef<SVGSVGElement>>("svg");
  private readonly deployRef = viewChild<ElementRef<HTMLButtonElement>>("deployButton");
  private readonly tabRefs = viewChildren<ElementRef<HTMLButtonElement>>("tab");
  private readonly itemRefs = viewChildren<ElementRef<HTMLButtonElement>>("item");
  private readonly fromPickRef = viewChild<ElementRef<HTMLButtonElement>>("fromPick");
  private readonly toPickRef = viewChild<ElementRef<HTMLButtonElement>>("toPick");

  protected readonly rootClass = computed(() => cn("ui-mrc", this.className()));

  protected readonly count = computed(() => this.models().length);
  protected readonly height = computed(() => this.count() * ROW + SLACK);
  protected readonly ground = computed(() => this.height() / 2);
  protected readonly endX = computed(() => this.width() * 0.5811);

  private readonly activeIndex = computed(() =>
    Math.max(
      0,
      this.strategies().findIndex((entry) => entry.id === this.strategyState.value()),
    ),
  );
  private readonly active = computed(() => this.strategies()[this.activeIndex()]);

  protected readonly percents = computed(() => {
    const strategy = this.active();
    const shares = this.models().map((model) => Math.max(0, strategy?.shares[model.id] ?? 0));
    return rounding(shares.some((value) => value > 0) ? shares : this.models().map(() => 1));
  });
  protected readonly blended = computed(() =>
    this.percents().reduce(
      (sum, percent, index) => sum + (percent / 100) * (this.models()[index]?.cost ?? 0),
      0,
    ),
  );

  private readonly liveStrategy = computed(() =>
    this.strategies().find((entry) => entry.id === this.deployedPolicy.value().strategy),
  );
  private readonly livePercents = computed(() => {
    const shares = this.models().map((model) =>
      Math.max(0, this.liveStrategy()?.shares[model.id] ?? 0),
    );
    return rounding(shares.some((value) => value > 0) ? shares : this.models().map(() => 1));
  });
  private readonly liveBlended = computed(() =>
    this.livePercents().reduce(
      (sum, percent, index) => sum + (percent / 100) * (this.models()[index]?.cost ?? 0),
      0,
    ),
  );
  protected readonly delta = computed(() => {
    const live = this.liveBlended();
    return live ? Math.round(((this.blended() - live) / live) * 100) : 0;
  });
  protected readonly absDelta = computed(() => Math.abs(this.delta()));

  protected readonly fromId = computed(() => {
    const fallback = this.fallbackState.value();
    return this.models().some((model) => model.id === fallback.from)
      ? fallback.from
      : (this.models()[0]?.id ?? "");
  });
  protected readonly toId = computed(() => {
    const fromId = this.fromId();
    const fallback = this.fallbackState.value();
    return this.models().some((model) => model.id === fallback.to && model.id !== fromId)
      ? fallback.to
      : (this.models().find((model) => model.id !== fromId)?.id ?? "");
  });
  protected readonly fromModel = computed(() =>
    this.models().find((model) => model.id === this.fromId()),
  );
  protected readonly toModel = computed(() =>
    this.models().find((model) => model.id === this.toId()),
  );

  protected readonly dirty = computed(() => {
    const deployed = this.deployedPolicy.value();
    const fallback = this.fallbackState.value();
    return (
      this.strategyState.value() !== deployed.strategy ||
      fallback.enabled !== deployed.fallback.enabled ||
      this.fromId() !== deployed.fallback.from ||
      this.toId() !== deployed.fallback.to
    );
  });

  protected readonly policy = computed<RouterPolicy>(() => ({
    strategy: this.strategyState.value(),
    fallback: {
      enabled: this.fallbackState.value().enabled,
      from: this.fromId(),
      to: this.toId(),
    },
  }));

  protected readonly revisionLabel = computed(() => this.revision() ?? this.version());

  protected readonly statusLabel = computed(() => {
    const revision = this.revisionLabel();
    if (this.busy()) return `Policy v${revision} · Deploying…`;
    if (this.dirty()) return `Policy v${revision} · Unsaved changes`;
    const environment = this.environment();
    return environment
      ? `Policy v${revision} · ${this.deployed() ? "Deployed to" : "Live on"} ${environment}`
      : `Policy v${revision} · Live`;
  });

  private readonly lanes = computed(() =>
    this.models().map((_, index) => FIRST + index * ROW + LABEL / 2),
  );

  protected readonly routes = computed<RouteRow[]>(() => {
    const ground = this.ground();
    const width = this.width();
    const lanes = this.lanes();
    return this.models().map((model, index) => {
      const percent = this.percents()[index] ?? 0;
      return {
        index,
        model,
        color: model.color ?? COLORS[index % COLORS.length]!,
        lane: lanes[index] ?? ground,
        percent,
        d: pathOf(ground, lanes[index] ?? ground, width),
        strokeWidth: Number((2 + percent * 0.16).toFixed(2)),
        p95: secondsOf(model.p95),
        cost: moneyOf(model.cost),
        providerLabel: model.provider ? `${model.name}, ${model.provider}` : model.name,
        title: model.provider ? `${model.name} · ${model.provider}` : model.name,
      };
    });
  });

  protected readonly streaks = computed<StreakRow[]>(() => {
    const ground = this.ground();
    const width = this.width();
    const lanes = this.lanes();
    const busiest = this.models()
      .map((_, index) => ({ index, share: this.percents()[index] ?? 0 }))
      .toSorted((a, b) => b.share - a.share || a.index - b.index)
      .map((entry) => entry.index);
    return busiest.map((index) => {
      const model = this.models()[index]!;
      return {
        model,
        color: model.color ?? COLORS[index % COLORS.length]!,
        d: pathOf(ground, lanes[index] ?? ground, width),
        layers: Array.from({ length: STREAKS }, (_, layer) => layer),
      };
    });
  });

  constructor() {
    effect((onCleanup) => {
      const element = this.flowRef()?.nativeElement;
      if (!element) return;
      const measure = (): void => {
        const next = Math.max(0, element.clientWidth);
        if (next > 0) this.width.set(next);
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      const svg = this.svgRef()?.nativeElement;
      const count = this.count();
      if (!svg || count === 0) return;
      const percents = this.percents();
      const groups = Array.from(svg.querySelectorAll<SVGGElement>(".ui-mrc__streak"));
      const paint = (offset: number): void => {
        groups.forEach((group, index) => {
          const model = index % Math.max(1, count);
          const share = (percents[model] ?? 0) / 100;
          const period = 4.2 - share * 2.4;
          const phase = (index / Math.max(1, count)) * 0.37;
          const head = ((offset / (period * 1000) + phase) % 1) * 328.563;
          const paths = group.querySelectorAll<SVGPathElement>("path");
          paths.forEach((path, layer) => {
            path.style.strokeDashoffset = `${-(head - layer * 1.5)}`;
          });
          group.style.opacity = `${0.12 + 0.88 * Math.min(1, share * 4)}`;
        });
      };
      if (calmMotion()) {
        paint(0);
        return;
      }
      let frame = 0;
      const start = performance.now();
      const tick = (): void => {
        paint(performance.now() - start);
        frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      onCleanup(() => cancelAnimationFrame(frame));
    });

    effect((onCleanup) => {
      const menu = this.menu();
      if (menu === null) return;
      const close = (event: PointerEvent): void => {
        const pick = this.pickRef(menu)?.nativeElement;
        if (pick && event.target instanceof Node && pick.contains(event.target)) return;
        this.menu.set(null);
      };
      document.addEventListener("pointerdown", close);
      onCleanup(() => document.removeEventListener("pointerdown", close));
    });

    afterRenderEffect(() => {
      if (this.menu() === null) return;
      const items = this.itemRefs();
      const active = Math.min(Math.max(this.pickActive(), 0), Math.max(items.length - 1, 0));
      items[active]?.nativeElement.focus();
    });

    afterNextRender(() => {
      const element = this.flowRef()?.nativeElement;
      if (!element) return;
      const measure = (): void => {
        const next = Math.max(0, element.clientWidth);
        if (next > 0) this.width.set(next);
      };
      measure();
    });
  }

  protected moneyOf(cost: number): string {
    return moneyOf(cost);
  }

  protected firstAt(index: number): number {
    return FIRST + index * ROW;
  }

  protected tabIndexFor(index: number): number {
    return this.strategies()[index]?.id === this.strategyState.value() ||
      this.strategies().length === 1
      ? 0
      : index === this.activeIndex()
        ? 0
        : -1;
  }

  protected edit(next: RouterPolicy): void {
    this.strategyState.set(next.strategy);
    this.fallbackState.set(next.fallback);
    this.deployed.set(false);
    this.onChange.emit(next);
  }

  protected onFallbackToggle(checked: boolean): void {
    this.edit({
      strategy: this.strategyState.value(),
      fallback: { enabled: checked, from: this.fromId(), to: this.toId() },
    });
  }

  protected onTabKey(event: KeyboardEvent, index: number): void {
    const total = this.strategies().length;
    if (total === 0) return;
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % total;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp")
      next = (index - 1 + total) % total;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = total - 1;
    else return;
    event.preventDefault();
    this.tabRefs()[next]?.nativeElement.focus();
    const entry = this.strategies()[next];
    if (entry) this.edit({ strategy: entry.id, fallback: this.fallbackState.value() });
  }

  private pickKey(event: KeyboardEvent, index: number): void {
    const count = this.models().length;
    if (count === 0) return;
    let next = index;
    if (event.key === "ArrowDown") next = (index + 1) % count;
    else if (event.key === "ArrowUp") next = (index - 1 + count) % count;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    else return;
    event.preventDefault();
    this.pickActive.set(next);
  }

  protected onItemKey(event: KeyboardEvent, index: number, side: "from" | "to"): void {
    if (event.key === "Escape") {
      event.preventDefault();
      this.menu.set(null);
      this.pickRef(side)?.nativeElement.focus();
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const model = this.models()[Math.min(this.pickActive(), this.models().length - 1)];
      if (model) this.choose(side, model.id);
      return;
    }
    this.pickKey(event, index);
  }

  protected openPick(side: "from" | "to", modelId: string | undefined): void {
    this.pickActive.set(
      Math.max(
        0,
        this.models().findIndex((entry) => entry.id === modelId),
      ),
    );
    this.menu.set(this.menu() === side ? null : side);
  }

  protected onPickKey(
    event: KeyboardEvent,
    side: "from" | "to",
    modelId: string | undefined,
  ): void {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this.pickActive.set(
        Math.max(
          0,
          this.models().findIndex((entry) => entry.id === modelId),
        ),
      );
      this.menu.set(side);
    }
    if (event.key === "Escape") this.menu.set(null);
    if (event.key === "Tab") this.menu.set(null);
  }

  protected choose(side: "from" | "to", id: string): void {
    const fallback = this.fallbackState.value();
    const next =
      side === "from"
        ? {
            enabled: fallback.enabled,
            from: id,
            to: id === this.toId() ? this.fromId() : this.toId(),
          }
        : {
            enabled: fallback.enabled,
            from: id === this.fromId() ? this.toId() : this.fromId(),
            to: id,
          };
    this.edit({ strategy: this.strategyState.value(), fallback: next });
    this.menu.set(null);
    this.pickRef(side)?.nativeElement.focus();
  }

  private pickRef(side: "from" | "to"): ElementRef<HTMLButtonElement> | undefined {
    return side === "from" ? this.fromPickRef() : this.toPickRef();
  }

  protected async deploy(): Promise<void> {
    if (!this.dirty() || this.busy()) return;
    this.busy.set(true);
    try {
      const policy = this.policy();
      const { promise, resolve } = Promise.withResolvers<void>();
      window.setTimeout(resolve, calmMotion() ? 0 : 900);
      await Promise.all([this.onDeploy()?.(policy), promise]);
      this.deployedPolicy.set(policy);
      this.revision.update((value) => (value ?? this.version()) + 1);
      this.deployed.set(true);
    } finally {
      this.busy.set(false);
    }
  }

  protected revert(): void {
    const deployed = this.deployedPolicy.value();
    this.strategyState.set(deployed.strategy);
    this.fallbackState.set(deployed.fallback);
    this.deployed.set(false);
    this.onChange.emit(deployed);
    this.deployRef()?.nativeElement.focus();
  }
}
