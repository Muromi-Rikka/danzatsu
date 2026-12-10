import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from "@angular/core";
import type { ElementRef } from "@angular/core";
import { NgTemplateOutlet } from "@angular/common";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/angular/tabs";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/tool-access-map/tool-access-map.css";

export type MapAgentStatus = "queued" | "running" | "waiting" | "done" | "failed";
export type ToolCallStatus = "queued" | "running" | "waiting" | "done" | "failed";

export interface AccessTool {
  id: string;
  name: string;
  icon?: TemplateRef<unknown>;
  description?: string;
}

export interface AgentTool {
  id: string;
  name?: string;
  icon?: TemplateRef<unknown>;
  description?: string;
  calls?: ToolCall[];
}

export interface MapAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: TemplateRef<unknown>;
  status: MapAgentStatus;
  task?: string;
  tools: AgentTool[];
}

export interface ToolCall {
  id: string;
  status: ToolCallStatus;
  input: unknown;
  output?: unknown;
  error?: string;
  at?: number;
  duration?: number;
  replay?: boolean;
}

export interface ToolAccessMapProps {
  agents: MapAgent[];
  tools?: AccessTool[];
  agent?: string;
  defaultAgent?: string;
  onAgentChange?: (id: string) => void;
  onReplay?: (call: ToolCall, input: unknown, tool: AccessTool, agent: MapAgent) => void;
  renderTime?: (ms: number) => string;
  title?: string;
  className?: string;
}

const TOOL_W = 130;
const TOOL_H = 46;
const GAP = 12;
const ROW = TOOL_H + GAP;
const PAD = 14;
const CARD_W = 200;
const ELBOW = 8;
const NARROW = 540;

const GLINT: ReadonlyArray<readonly [number, number]> = [
  [0.28, 0.25],
  [0.16, 0.5],
  [0.07, 1],
];

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

const DEFAULT_FORMAT_TIME = (ms: number): string => {
  const total = Math.max(0, Math.round(ms / 1000));
  if (total >= 3600) {
    return `${Math.floor(total / 3600)}:${pad2(Math.floor((total % 3600) / 60))}:${pad2(total % 60)}`;
  }
  return `${Math.floor(total / 60)}:${pad2(total % 60)}`;
};

function formatLatency(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`;
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total}s`;
  return `${Math.floor(total / 60)}m ${pad2(total % 60)}s`;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

function finite(value: number | undefined): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => Array.from(word.replace(/^[^\p{L}\p{N}]+/u, ""))[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function pretty(value: unknown): string {
  if (value === undefined) return "";
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value, null, 2) ?? "undefined";
  } catch {
    return "";
  }
}

function preview(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return Object.entries(value)
      .map(([key, entry]) => `${key}: ${JSON.stringify(entry) ?? "undefined"}`)
      .join(", ");
  }
  return pretty(value).replace(/\s+/g, " ");
}

const STATUS_WORD: Record<MapAgentStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
};

type ToolState = "running" | "idle" | "failed" | "used" | "blocked";

function toolState(calls: ToolCall[]): ToolState {
  if (calls.some((call) => call.status === "running")) return "running";
  if (calls.length === 0) return "idle";
  if (calls[calls.length - 1]?.status === "failed") return "failed";
  return "used";
}

function normalizeCall(call: ToolCall): ToolCall {
  return { ...call, at: finite(call.at), duration: finite(call.duration) };
}

function mergeTools(agents: MapAgent[]): AccessTool[] {
  const seen = new Map<string, AccessTool>();
  for (const agent of agents) {
    for (const tool of agent.tools) {
      const existing = seen.get(tool.id);
      seen.set(tool.id, {
        id: tool.id,
        name: existing?.name ?? tool.name ?? tool.id,
        icon: existing?.icon ?? tool.icon,
        description: existing?.description ?? tool.description,
      });
    }
  }
  return [...seen.values()];
}

function columnHeight(count: number): number {
  if (count === 0) return 0;
  return count * TOOL_H + (count - 1) * GAP + PAD * 2;
}

function columnTop(count: number, mapHeight: number): number {
  return Math.max(0, (mapHeight - columnHeight(count)) / 2);
}

/** Elbow from a tool edge to the card edge, rounded by ELBOW at both bends. */
function edgePath(x1: number, y1: number, x2: number, y2: number): string {
  const vertical = y2 - y1;
  if (Math.abs(vertical) < 1) return `M${x1} ${y1}H${x2}`;
  const mx = Math.round((x1 + x2) / 2);
  const dirX = Math.sign(x2 - x1);
  const dirY = Math.sign(vertical);
  const radius = Math.min(ELBOW, Math.abs(vertical) / 2, Math.abs(mx - x1));
  return [
    `M${x1} ${y1}`,
    `H${mx - dirX * radius}`,
    `Q${mx} ${y1} ${mx} ${y1 + dirY * radius}`,
    `V${y2 - dirY * radius}`,
    `Q${mx} ${y2} ${mx + dirX * radius} ${y2}`,
    `H${x2}`,
  ].join("");
}

interface Row {
  tool: AccessTool;
  calls: ToolCall[];
  state: ToolState;
}

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

@Component({
  selector: "dz-tool-access-map",
  imports: [NgTemplateOutlet, Tabs, TabsList, TabsPanel, TabsTab],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiTabs
      [attr.class]="rootClass()"
      [attr.data-narrow]="narrow() ? '' : null"
      [value]="current()?.id ?? null"
      (valueChange)="onTabValue($event)"
    >
      <header class="ui-tamc__head">
        <span class="ui-tamc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M5.6 8H2.8M10.4 8h2.8M8 5.6V3M8 10.4V13"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              opacity="0.45"
            />
            <rect x="5.2" y="5.2" width="5.6" height="5.6" rx="1.6" fill="currentColor" />
            <circle cx="2.2" cy="8" r="1.4" fill="currentColor" />
            <circle cx="13.8" cy="8" r="1.4" fill="currentColor" />
          </svg>
        </span>
        <span class="ui-tamc__title" dir="auto">{{ title() }}</span>
        <span
          class="ui-tamc__live"
          [attr.data-on]="runningCount() > 0 ? '' : null"
          [attr.aria-hidden]="runningCount() > 0 ? null : 'true'"
        >
          <ng-container *ngTemplateOutlet="spinnerIcon" />
          {{ shownRunning() }}
          <span class="ui-tamc__live-word"> running</span>
        </span>
        <span class="ui-tamc__sum" aria-live="polite">
          <span class="ui-tamc__sum-tools"
            >{{ allowedCount() }}/{{ plural(rows().length, "tool") }}</span
          >
          <span class="ui-tamc__sum-calls">
            <span class="ui-tamc__sum-dot">· </span>
            {{ plural(callCount(), "call") }}
          </span>
        </span>
      </header>

      @if (agents().length > 1) {
        <div
          #agentStrip
          uiTabsList
          class="ui-tamc__agents"
          aria-label="Agents"
          [attr.data-more]="more() ? '' : null"
          (scroll)="measureMore()"
        >
          @for (entry of agents(); track entry.id) {
            <button uiTabsTab [value]="entry.id" class="ui-tamc__agent-tab">
              <span class="ui-tamc__tab-avatar" [attr.data-logo]="entry.avatar ? '' : null">
                @if (entry.avatar) {
                  <ng-container *ngTemplateOutlet="entry.avatar" />
                } @else {
                  {{ initials(entry.name) }}
                }
              </span>
              <span class="ui-tamc__tab-name" dir="auto" [attr.title]="entry.name">{{
                entry.name
              }}</span>
            </button>
          }
        </div>
      }

      @if (current(); as agent) {
        <div
          #stage
          uiTabsPanel
          [value]="agent.id"
          class="ui-tamc__stage"
          [attr.aria-label]="'Tools of ' + agent.name"
          [attr.style]="stageStyle()"
        >
          <div
            class="ui-tamc__map"
            [attr.inert]="openToolId() ? '' : null"
            [attr.aria-hidden]="openToolId() ? 'true' : null"
          >
            @if (!narrow() && width() > 0) {
              <svg
                class="ui-tamc__lines"
                [attr.width]="mapWidth()"
                [attr.height]="mapHeight()"
                aria-hidden="true"
              >
                <g>
                  @for (row of rows(); track row.tool.id) {
                    <path class="ui-tamc__base" [attr.d]="pathFor(row)" pathLength="1" />
                  }
                </g>
                <g>
                  @for (row of rows(); track row.tool.id) {
                    @if (row.state !== "blocked") {
                      <path
                        class="ui-tamc__line"
                        [attr.d]="pathFor(row)"
                        pathLength="1"
                        [attr.style]="lineStyle(row)"
                      />
                    }
                  }
                </g>
                @for (row of rows(); track row.tool.id) {
                  @if (row.state === "running") {
                    <g [attr.data-state]="row.state" [attr.style]="lineStyle(row)">
                      <path
                        class="ui-tamc__line ui-tamc__line--top"
                        [attr.d]="pathFor(row)"
                        pathLength="1"
                      />
                      @for (glint of glints; track glint[0]) {
                        <path
                          class="ui-tamc__glint"
                          [attr.d]="pathFor(row)"
                          pathLength="1"
                          [attr.style]="glintStyle(glint)"
                        />
                      }
                    </g>
                  }
                }
                @if (leftCount() > 0) {
                  <circle
                    class="ui-tamc__joint"
                    [attr.data-on]="anyAllowed(true) ? '' : null"
                    [attr.cx]="centerX() - cardWidth / 2"
                    [attr.cy]="centerY()"
                    r="3"
                  />
                }
                @if (rightCount() > 0) {
                  <circle
                    class="ui-tamc__joint"
                    [attr.data-on]="anyAllowed(false) ? '' : null"
                    [attr.cx]="centerX() + cardWidth / 2"
                    [attr.cy]="centerY()"
                    r="3"
                  />
                }
              </svg>
            }

            <div
              class="ui-tamc__card"
              [attr.data-status]="agent.status"
              [attr.style]="narrow() ? null : cardStyle()"
            >
              <div class="ui-tamc__card-body">
                <div class="ui-tamc__card-top">
                  <span class="ui-tamc__avatar" [attr.data-logo]="agent.avatar ? '' : null">
                    @if (agent.avatar) {
                      <ng-container *ngTemplateOutlet="agent.avatar" />
                    } @else {
                      {{ initials(agent.name) }}
                    }
                  </span>
                  <span class="ui-tamc__who">
                    <span class="ui-tamc__name" dir="auto" [attr.title]="agent.name">{{
                      agent.name
                    }}</span>
                    @if (agent.model) {
                      <span class="ui-tamc__model" [attr.title]="agent.model">{{
                        agent.model
                      }}</span>
                    }
                  </span>
                  <span class="ui-tamc__status" [attr.data-status]="agent.status">
                    @if (agent.status === "running") {
                      <ng-container *ngTemplateOutlet="spinnerIcon" />
                    }
                    {{ statusWord(agent.status) }}
                  </span>
                </div>
                @if (agent.task) {
                  <p class="ui-tamc__task" dir="auto" [attr.title]="agent.task">
                    {{ agent.task }}
                  </p>
                }
              </div>
            </div>

            @if (rows().length === 0) {
              <p class="ui-tamc__none">No tools</p>
            }

            <div class="ui-tamc__tools">
              @for (row of rows(); track row.tool.id) {
                <button
                  type="button"
                  class="ui-tamc__tool"
                  [attr.data-tool]="row.tool.id"
                  [attr.data-state]="row.state"
                  [attr.aria-disabled]="row.state === 'blocked' ? 'true' : null"
                  [attr.tabindex]="row.state === 'blocked' ? -1 : null"
                  [attr.aria-label]="toolLabel(row)"
                  [attr.style]="toolStyle(row)"
                  (click)="openTool(row)"
                >
                  <span class="ui-tamc__tool-top">
                    <span class="ui-tamc__tile">
                      @if (row.tool.icon) {
                        <ng-container *ngTemplateOutlet="row.tool.icon" />
                      } @else {
                        {{ initials(row.tool.name).slice(0, 1) }}
                      }
                    </span>
                    <span class="ui-tamc__tool-name" dir="auto" [attr.title]="row.tool.name">{{
                      row.tool.name
                    }}</span>
                    @if (row.calls.length > 0) {
                      <span class="ui-tamc__count">{{ row.calls.length }}×</span>
                    }
                  </span>
                  <span class="ui-tamc__tool-meta">
                    @if (row.state === "running") {
                      <span class="ui-tamc__badge" data-kind="running">Running</span>
                    } @else if (row.state === "failed") {
                      <span class="ui-tamc__badge" data-kind="failed">Failed</span>
                    } @else if (row.state === "used") {
                      Last call {{ lastDuration(row) }}
                    } @else if (row.state === "blocked") {
                      No access
                    } @else {
                      Not used yet
                    }
                  </span>
                </button>
              }
            </div>
          </div>

          @if (openRow(); as row) {
            <section
              class="ui-tamc__panel"
              [attr.aria-label]="'Calls to ' + row.tool.name"
              (keydown)="onPanelKey($event)"
            >
              <div class="ui-tamc__panel-head">
                <button
                  #back
                  type="button"
                  class="ui-tamc__back"
                  aria-label="Back to the map"
                  (click)="close()"
                >
                  <ng-container *ngTemplateOutlet="arrowIcon" />
                </button>
                <span class="ui-tamc__tile">
                  @if (row.tool.icon) {
                    <ng-container *ngTemplateOutlet="row.tool.icon" />
                  } @else {
                    {{ initials(row.tool.name).slice(0, 1) }}
                  }
                </span>
                <span class="ui-tamc__panel-name" dir="auto">{{ row.tool.name }}</span>
                @if (row.tool.description) {
                  <span
                    class="ui-tamc__panel-desc"
                    dir="auto"
                    [attr.title]="row.tool.description"
                    >{{ row.tool.description }}</span
                  >
                }
                <span class="ui-tamc__panel-sum">{{ plural(openCalls().length, "call") }}</span>
              </div>
              @if (openCalls().length === 0) {
                <p class="ui-tamc__empty">{{ agent.name }} hasn't called it yet</p>
              } @else {
                <div class="ui-tamc__panel-body">
                  <ol class="ui-tamc__calls" aria-label="Calls" (keydown)="onCallsKey($event)">
                    @for (call of reversedCalls(); track call.id) {
                      <li>
                        <button
                          type="button"
                          class="ui-tamc__call"
                          [attr.aria-pressed]="call === active()"
                          [attr.tabindex]="call === active() ? 0 : -1"
                          (click)="selectCall(call)"
                        >
                          <span class="ui-tamc__call-icon" [attr.data-status]="call.status">
                            @if (call.status === "running") {
                              <ng-container *ngTemplateOutlet="spinnerIcon" />
                            } @else if (call.status === "failed") {
                              <ng-container *ngTemplateOutlet="failedIcon" />
                            } @else {
                              <ng-container *ngTemplateOutlet="doneIcon" />
                            }
                          </span>
                          <span class="ui-tamc__call-text" [attr.title]="previewCall(call)">{{
                            previewCall(call)
                          }}</span>
                          @if (call.replay) {
                            <span class="ui-tamc__chip">Replay</span>
                          }
                          <span class="ui-tamc__call-time">{{ callTime(call) }}</span>
                        </button>
                      </li>
                    }
                  </ol>

                  @if (active(); as call) {
                    <div class="ui-tamc__detail">
                      <div class="ui-tamc__label">
                        Input
                        @if (call.at !== undefined) {
                          <span class="ui-tamc__label-meta">{{ timeOf(call.at) }}</span>
                        }
                      </div>
                      @if (edit() === null) {
                        <pre class="ui-tamc__code">{{ pretty(call.input) }}</pre>
                      } @else {
                        <textarea
                          #editor
                          class="ui-tamc__code ui-tamc__edit"
                          spellcheck="false"
                          aria-label="Input to replay with"
                          [attr.aria-invalid]="valid() ? null : 'true'"
                          [value]="edit() ?? ''"
                          (input)="onEditInput($event)"
                          (keydown)="onEditKey($event)"
                        ></textarea>
                      }
                      <div class="ui-tamc__label">
                        {{ call.status === "failed" ? "Error" : "Output" }}
                        @if (call.duration !== undefined) {
                          <span class="ui-tamc__label-meta">{{
                            formatLatency(call.duration)
                          }}</span>
                        }
                      </div>
                      @if (call.status === "running") {
                        <p class="ui-tamc__code ui-tamc__waiting">Waiting for the result</p>
                      } @else {
                        <pre
                          class="ui-tamc__code"
                          [attr.data-error]="call.status === 'failed' ? '' : null"
                          >{{ outputText(call) }}</pre>
                      }
                      @if (hasReplay()) {
                        <div class="ui-tamc__actions">
                          @if (edit() !== null && !valid()) {
                            <span class="ui-tamc__invalid">Not valid JSON</span>
                          }
                          @if (edit() === null) {
                            <button
                              type="button"
                              class="ui-tamc__btn"
                              [disabled]="call.status === 'running'"
                              (click)="beginEdit()"
                            >
                              Edit input
                            </button>
                          } @else {
                            <button type="button" class="ui-tamc__btn" (click)="edit.set(null)">
                              Cancel
                            </button>
                          }
                          <button
                            type="button"
                            class="ui-tamc__btn ui-tamc__btn--primary"
                            [disabled]="!valid() || call.status === 'running'"
                            (click)="replay()"
                          >
                            <ng-container *ngTemplateOutlet="replayIcon" />
                            {{ edit() === null ? "Replay" : "Run" }}
                          </button>
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            </section>
          }
        </div>
      } @else {
        <div class="ui-tamc__stage" role="tabpanel" aria-label="Tools">
          <p class="ui-tamc__empty">No agents yet</p>
        </div>
      }

      <ng-template #spinnerIcon>
        <svg
          class="ui-tamc__spin"
          width="10"
          height="10"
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
            strokeWidth="3"
          />
          <path
            d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="3"
          />
        </svg>
      </ng-template>
      <ng-template #doneIcon>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M5 14L8.5 17.5L19 6.5"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2.4"
          />
        </svg>
      </ng-template>
      <ng-template #failedIcon>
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
      </ng-template>
      <ng-template #arrowIcon>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M15 6C15 6 9 10.4189 9 12C9 13.5812 15 18 15 18"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </ng-template>
      <ng-template #replayIcon>
        <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="M2.6 3.6A4 4 0 1 1 2 6.4"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M2.2 1.6v2.4h2.4"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ToolAccessMap {
  readonly agents = input.required<MapAgent[]>();
  readonly tools = input<AccessTool[]>();
  readonly agent = input<string>();
  readonly defaultAgent = input<string>();
  readonly renderTime = input<(ms: number) => string>(DEFAULT_FORMAT_TIME);
  readonly title = input("Tool access");
  readonly className = input("");

  readonly onAgentChange = output<string>();
  readonly onReplay = output<{
    call: ToolCall;
    input: unknown;
    tool: AccessTool;
    agent: MapAgent;
  }>();

  protected readonly glints = GLINT;
  protected readonly cardWidth = CARD_W;

  protected readonly width = signal(0);
  protected readonly more = signal(false);
  protected readonly localAgent = signal<string | undefined>(undefined);
  protected readonly openId = signal<string | null>(null);
  protected readonly selectedId = signal<string | null>(null);
  protected readonly edit = signal<string | null>(null);

  private readonly stageRef = viewChild<ElementRef<HTMLElement>>("stage");
  private readonly agentsRef = viewChild<ElementRef<HTMLElement>>("agentStrip");
  private readonly backRef = viewChild<ElementRef<HTMLButtonElement>>("back");
  private readonly editorRef = viewChild<ElementRef<HTMLTextAreaElement>>("editor");
  private returnFocus: string | null = null;

  protected readonly rootClass = computed(() => cn("ui-tamc", this.className()));

  protected readonly list = computed<AccessTool[]>(() => {
    const tools = this.tools();
    return tools && tools.length > 0 ? tools : mergeTools(this.agents());
  });

  protected readonly current = computed<MapAgent | undefined>(() => {
    const id = this.agent() ?? this.localAgent() ?? this.defaultAgent() ?? this.agents()[0]?.id;
    const agents = this.agents();
    return agents.find((entry) => entry.id === id) ?? agents[0];
  });

  protected readonly granted = computed(
    () => new Map((this.current()?.tools ?? []).map((tool) => [tool.id, tool] as const)),
  );

  protected readonly narrow = computed(() => this.width() > 0 && this.width() < NARROW);
  protected readonly leftCount = computed(() => Math.ceil(this.list().length / 2));
  protected readonly rightCount = computed(() => this.list().length - this.leftCount());
  protected readonly mapHeight = computed(() =>
    Math.max(columnHeight(Math.max(this.leftCount(), this.rightCount())), 148),
  );
  protected readonly mapWidth = computed(() => this.width() || 680);
  protected readonly centerX = computed(() => this.mapWidth() / 2);
  protected readonly centerY = computed(() => this.mapHeight() / 2);

  protected readonly rows = computed<Row[]>(() =>
    this.list().map((tool) => {
      const own = this.granted().get(tool.id);
      const calls = (own?.calls ?? []).map(normalizeCall);
      return {
        tool: {
          ...tool,
          name: own?.name ?? tool.name,
          icon: own?.icon ?? tool.icon,
          description: own?.description ?? tool.description,
        },
        calls,
        state: own ? toolState(calls) : "blocked",
      };
    }),
  );

  protected readonly openRow = computed<Row | null>(() => {
    const id = this.openId();
    return id
      ? (this.rows().find((row) => row.tool.id === id && row.state !== "blocked") ?? null)
      : null;
  });

  protected readonly openCalls = computed(() => this.openRow()?.calls ?? []);
  protected readonly active = computed(() => {
    const calls = this.openCalls();
    return calls.find((call) => call.id === this.selectedId()) ?? calls.at(-1);
  });
  protected readonly openToolId = computed(() => (this.openRow() ? this.openId() : null));
  protected readonly runningCount = computed(
    () => this.rows().filter((row) => row.state === "running").length,
  );
  protected readonly shownRunning = computed(() =>
    this.runningCount() > 0 ? this.runningCount() : 1,
  );
  protected readonly allowedCount = computed(
    () => this.rows().filter((row) => row.state !== "blocked").length,
  );
  protected readonly callCount = computed(() =>
    this.rows().reduce((total, row) => total + row.calls.length, 0),
  );
  protected readonly hasReplay = computed(() => hasListeners(this.onReplay));
  protected readonly editing = computed(() => this.edit() !== null);
  protected readonly draft = computed(() => {
    const edit = this.edit();
    if (edit !== null) return edit;
    const active = this.active();
    return active ? pretty(active.input) : "";
  });
  protected readonly valid = computed(() => {
    const active = this.active();
    if (!active || typeof active.input === "string") return true;
    try {
      JSON.parse(this.draft());
      return true;
    } catch {
      return false;
    }
  });

  protected readonly stageStyle = computed(() =>
    cssText({ "--ui-tamc-map-h": `${this.stageHeight()}px` }),
  );
  protected readonly cardStyle = computed(() =>
    cssText({ left: `${this.centerX() - CARD_W / 2}px`, top: `${this.centerY()}px` }),
  );

  constructor() {
    effect((onCleanup) => {
      const element = this.stageRef()?.nativeElement;
      if (!element) return;
      const measure = () => this.width.set(element.clientWidth);
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      const element = this.agentsRef()?.nativeElement;
      this.agents().length;
      this.width();
      if (!element) return;
      const measure = () => this.measureMore();
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });

    effect(() => {
      if (this.editing()) this.editorRef()?.nativeElement.focus();
    });

    effect(() => {
      const open = this.openToolId();
      if (open) {
        this.backRef()?.nativeElement.focus();
        return;
      }
      if (!this.returnFocus) return;
      const id = this.returnFocus;
      this.returnFocus = null;
      const stage = this.stageRef()?.nativeElement;
      const target = stage?.querySelector<HTMLElement>(`.ui-tamc__tool[data-tool="${id}"]`);
      target?.focus();
    });
  }

  protected stageHeight(): number {
    if (this.openToolId()) {
      return this.narrow() ? 460 : Math.max(this.mapHeight(), 320);
    }
    return this.mapHeight();
  }

  protected plural = plural;
  protected initials = initials;
  protected pretty = pretty;
  protected preview = preview;
  protected formatLatency = formatLatency;
  protected cssText = cssText;

  protected lineStyle(row: Row): string {
    return cssText({ "--ui-tamc-k": this.columnFor(row) });
  }

  protected glintStyle(glint: readonly [number, number]): string {
    return cssText({ "--ui-tamc-l": glint[0], opacity: glint[1] });
  }

  protected timeOf(at: number): string {
    return this.renderTime()(at);
  }

  protected outputText(call: ToolCall): string {
    const output = pretty(call.output);
    if (call.status === "failed") return (call.error ?? output) || "Failed";
    return output || "No output";
  }

  protected statusWord(status: MapAgentStatus): string {
    return STATUS_WORD[status];
  }

  protected columnFor(row: Row): number {
    const index = this.rows().indexOf(row);
    const left = index < this.leftCount();
    return left ? index : index - this.leftCount();
  }

  protected spotOf(index: number) {
    const left = index < this.leftCount();
    const column = left ? index : index - this.leftCount();
    const count = left ? this.leftCount() : this.rightCount();
    return {
      left,
      column,
      x: left ? 0 : this.mapWidth() - TOOL_W,
      y: columnTop(count, this.mapHeight()) + column * ROW,
    };
  }

  protected pathFor(row: Row): string {
    const index = this.rows().indexOf(row);
    const spot = this.spotOf(index);
    return edgePath(
      spot.left ? TOOL_W : spot.x,
      spot.y + TOOL_H / 2,
      spot.left ? this.centerX() - CARD_W / 2 : this.centerX() + CARD_W / 2,
      this.centerY(),
    );
  }

  protected toolStyle(row: Row): string {
    const index = this.rows().indexOf(row);
    const spot = this.spotOf(index);
    return this.narrow()
      ? cssText({ "--ui-tamc-k": index, "--ui-tamc-from": spot.left ? "-14px 0" : "14px 0" })
      : cssText({
          "--ui-tamc-k": spot.column,
          "--ui-tamc-from": spot.left ? "-14px 0" : "14px 0",
          left: `${spot.x}px`,
          top: `${spot.y}px`,
        });
  }

  protected toolLabel(row: Row): string {
    if (row.state === "blocked") return `${row.tool.name}, no access`;
    const stateWord =
      row.state === "idle" ? "not used yet" : row.state === "used" ? "used" : row.state;
    return `${row.tool.name}, ${stateWord}, ${plural(row.calls.length, "call")} – open its calls`;
  }

  protected lastDuration(row: Row): string {
    const duration = row.calls.at(-1)?.duration;
    return duration === undefined ? "done" : formatLatency(duration);
  }

  protected previewCall(call: ToolCall): string {
    return preview(call.input);
  }

  protected callTime(call: ToolCall): string {
    if (call.status === "running") return "…";
    if (call.duration === undefined) {
      return call.at === undefined ? "" : this.renderTime()(call.at);
    }
    return formatLatency(call.duration);
  }

  protected reversedCalls(): ToolCall[] {
    return this.openCalls().toReversed();
  }

  protected anyAllowed(left: boolean): boolean {
    return this.rows().some(
      (row, index) =>
        (left ? index < this.leftCount() : index >= this.leftCount()) && row.state !== "blocked",
    );
  }

  protected measureMore(): void {
    const element = this.agentsRef()?.nativeElement;
    if (!element) return;
    this.more.set(element.scrollLeft + element.clientWidth < element.scrollWidth - 1);
  }

  protected onTabValue(next: string | null): void {
    if (next !== null) this.pickAgent(next);
  }

  protected pickAgent(id: string): void {
    if (id === this.current()?.id) return;
    if (this.agent() === undefined) this.localAgent.set(id);
    this.onAgentChange.emit(id);
    this.openId.set(null);
    this.edit.set(null);
  }

  protected close(): void {
    const open = this.openToolId();
    if (open) this.returnFocus = open;
    this.openId.set(null);
    this.edit.set(null);
    this.selectedId.set(null);
  }

  protected openTool(row: Row): void {
    if (row.state === "blocked") return;
    this.openId.set(row.tool.id);
    this.selectedId.set(null);
    this.edit.set(null);
  }

  protected onPanelKey(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    event.preventDefault();
    this.close();
  }

  protected onCallsKey(event: KeyboardEvent): void {
    const reversed = this.openCalls().toReversed();
    const at = Math.max(
      0,
      reversed.findIndex((call) => call.id === this.active()?.id),
    );
    if (event.key === "ArrowDown") this.stepCall(event, at + 1);
    else if (event.key === "ArrowUp") this.stepCall(event, at - 1);
    else if (event.key === "Home") this.stepCall(event, 0);
    else if (event.key === "End") this.stepCall(event, reversed.length - 1);
  }

  protected stepCall(event: KeyboardEvent, target: number): void {
    const reversed = this.openCalls().toReversed();
    if (target < 0 || target >= reversed.length) return;
    event.preventDefault();
    const call = reversed[target];
    if (!call) return;
    this.selectedId.set(call.id);
    this.edit.set(null);
    const nodes = (event.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
      ".ui-tamc__call",
    );
    nodes[target]?.focus();
  }

  protected selectCall(call: ToolCall): void {
    this.selectedId.set(call.id);
    this.edit.set(null);
  }

  protected beginEdit(): void {
    const active = this.active();
    if (!active) return;
    this.edit.set(pretty(active.input));
  }

  protected onEditInput(event: Event): void {
    this.edit.set((event.target as HTMLTextAreaElement).value);
  }

  protected onEditKey(event: KeyboardEvent): void {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      this.replay();
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.edit.set(null);
    }
  }

  protected replay(): void {
    const row = this.openRow();
    const active = this.active();
    const current = this.current();
    if (!this.hasReplay() || !row || !active || !current || !this.valid()) return;
    if (active.status === "running") return;
    const edit = this.edit();
    const payload =
      edit === null ? active.input : typeof active.input === "string" ? edit : JSON.parse(edit);
    this.onReplay.emit({ call: active, input: payload, tool: row.tool, agent: current });
    this.edit.set(null);
    this.selectedId.set(null);
  }
}
