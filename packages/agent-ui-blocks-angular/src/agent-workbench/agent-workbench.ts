import { NgTemplateOutlet } from "@angular/common";
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  signal,
  TemplateRef,
  viewChild,
  viewChildren,
} from "@angular/core";
import { Button as UiButton } from "@ui-sdk/angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-workbench/agent-workbench.css";

export interface WorkbenchDetail {
  label: string;
  value: string;
}

export interface WorkbenchTool {
  id: string;
  name: string;
  logo?: TemplateRef<unknown>;
  scope?: string;
  last?: string;
  when?: string;
  running?: boolean;
  details?: WorkbenchDetail[];
}

export interface WorkbenchFile {
  id: string;
  name: string;
  logo?: TemplateRef<unknown>;
  meta?: string;
  details?: WorkbenchDetail[];
}

export interface WorkbenchStep {
  id: string;
  label: string;
  /** Where the step reaches: a tool id, "files" or "user" — the wire to it carries the light. */
  at?: string;
  icon?: TemplateRef<unknown>;
  running?: boolean;
  state?: "done" | "running" | "failed";
}

export interface WorkbenchUser {
  name: string;
  message: string;
  photo?: string;
  avatar?: TemplateRef<unknown>;
}

export interface WorkbenchAgent {
  id: string;
  name: string;
  subtitle?: string;
  details?: WorkbenchDetail[];
}

export interface AgentWorkbenchProps {
  user: WorkbenchUser;
  agent: WorkbenchAgent;
  tools?: WorkbenchTool[];
  files?: WorkbenchFile[];
  steps?: WorkbenchStep[];
  reading?: string;
  done?: boolean;
  title?: string;
  className?: string;
}

const TOOL_SLOTS = 4;
const FILE_SLOTS = 4;
const CARD_TOOL_WIDTH = 236;
const DRAWER_LEAVE = 130;
const HIT_STYLE = "color-scheme: light";
const NINE = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];
const FOLDER_BODY =
  "M3.2 0h7.6c1.1 0 1.8.3 2.6 1l1.5 1.3c.6.5 1.2.7 2 .7h11.9A3.2 3.2 0 0 1 32 6.2v16.6a3.2 3.2 0 0 1-3.2 3.2H3.2A3.2 3.2 0 0 1 0 22.8V3.2A3.2 3.2 0 0 1 3.2 0Z";

let nextId = 0;

interface Wire {
  d: string;
  length: number;
  on: boolean;
}

interface Port {
  id: string;
  x: number;
  y: number;
  on: boolean;
}

interface Geometry {
  width: number;
  height: number;
  wires: Wire[];
  ports: Port[];
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

const EMPTY_GEOMETRY: Geometry = { width: 0, height: 0, wires: [], ports: [] };

const round = (value: number) => Math.round(value * 1000) / 1000;

@Component({
  selector: "dz-agent-workbench",
  imports: [NgTemplateOutlet, UiButton],
  styles: [":where(:host) { display: contents; }"],
  host: {
    "(document:pointerdown)": "onDocumentPointerdown($event)",
    "(document:keydown)": "onDocumentKeydown($event)",
  },
  template: `
    <section [attr.class]="rootClass()" [attr.aria-label]="title() ?? 'Agent workbench'">
      <div class="ui-awbc__stage" #stage>
        <svg
          class="ui-awbc__wires"
          [attr.width]="geometry().width"
          [attr.height]="geometry().height"
          [attr.viewBox]="'0 0 ' + geometry().width + ' ' + geometry().height"
          aria-hidden="true"
        >
          @for (wire of geometry().wires; track $index) {
            <path
              class="ui-awbc__wire"
              [attr.data-on]="wire.on ? '' : null"
              [attr.d]="wire.d"
            ></path>
          }
          @if (activeWire(); as wire) {
            <g class="ui-awbc__light">
              @for (index of EIGHT; track index) {
                <path
                  [attr.d]="wire.d"
                  [attr.style]="'stroke-dasharray: ' + lightDash(index, wire)"
                ></path>
              }
            </g>
          }
        </svg>
        <svg
          class="ui-awbc__wires ui-awbc__ports"
          [attr.width]="geometry().width"
          [attr.height]="geometry().height"
          [attr.viewBox]="'0 0 ' + geometry().width + ' ' + geometry().height"
          aria-hidden="true"
        >
          @for (port of geometry().ports; track port.id) {
            <circle
              [attr.cx]="port.x"
              [attr.cy]="port.y"
              r="3.25"
              class="ui-awbc__port"
              [attr.data-on]="port.on ? '' : null"
            ></circle>
          }
        </svg>

        <div
          class="ui-awbc__card ui-awbc__user"
          [attr.data-on]="steps().length ? '' : null"
          #userCard
        >
          <div class="ui-awbc__who">
            <span class="ui-awbc__avatar" [attr.data-photo]="user().photo ? '' : null">
              @if (user().avatar) {
                <ng-container *ngTemplateOutlet="user().avatar" />
              } @else if (user().photo && !photoFailed()) {
                <img alt="" [src]="user().photo" (error)="photoFailed.set(true)" />
              } @else {
                <span class="ui-awbc__mark" aria-hidden="true" data-person="">
                  @for (index of NINE; track index) {
                    <i data-on=""></i>
                  }
                </span>
              }
            </span>
            <span class="ui-awbc__name" dir="auto">{{ user().name }}</span>
          </div>
          <p class="ui-awbc__message" dir="auto">
            <span>{{ user().message }}</span>
          </p>
        </div>

        <div
          class="ui-awbc__card ui-awbc__agent"
          [attr.data-open]="openId() === 'agent' ? '' : null"
          #agentCard
        >
          <button
            uiButton
            unstyled
            type="button"
            class="ui-awbc__hit"
            [attr.style]="HIT_STYLE"
            data-awbc-trigger=""
            [attr.aria-label]="agent().name + ' – details'"
            [attr.aria-expanded]="openId() === 'agent'"
            (action)="toggle('agent', $event.event)"
          ></button>
          <div class="ui-awbc__agent-head">
            <span class="ui-awbc__avatar">
              <span class="ui-awbc__mark" aria-hidden="true" [attr.data-busy]="done() ? null : ''">
                @for (index of NINE; track index) {
                  <i
                    [attr.data-on]="markOn(index) ? '' : null"
                    [attr.style]="'animation-delay: ' + markDelay(index) + 'ms'"
                  ></i>
                }
              </span>
            </span>
            <span class="ui-awbc__agent-who">
              <b dir="auto">{{ agent().name }}</b>
              @if (agent().subtitle) {
                <span dir="auto">{{ agent().subtitle }}</span>
              }
            </span>
            <span class="ui-awbc__state" [attr.data-done]="done() ? '' : null">
              @if (done()) {
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                  <path
                    d="M2.5 6.4 4.9 8.8 9.5 3.6"
                    stroke="currentColor"
                    stroke-width="1.5"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                  ></path>
                </svg>
              } @else {
                <svg
                  class="ui-awbc__spinner"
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
                    stroke-opacity="0.25"
                    stroke-width="2.5"
                  ></circle>
                  <path
                    d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-width="2.5"
                  ></path>
                </svg>
              }
              {{ stateLabel() }}
            </span>
          </div>
          <ol class="ui-awbc__work" aria-label="What it does" aria-live="polite" [attr.id]="workId">
            @if (recent().length === 0) {
              <li class="ui-awbc__step ui-awbc__waiting">
                <span class="ui-awbc__step-text" dir="auto">Waiting for a request</span>
              </li>
            }
            @for (step of recent(); track step.id) {
              <li class="ui-awbc__step" [attr.data-live]="stepLive(step) ? '' : null">
                @if (step.icon) {
                  <span class="ui-awbc__step-logo" aria-hidden="true">
                    <ng-container *ngTemplateOutlet="step.icon" />
                  </span>
                } @else {
                  <span class="ui-awbc__step-icon" aria-hidden="true">
                    @if (stepLive(step)) {
                      <i class="ui-awbc__spin"></i>
                    } @else if (step.state === "failed") {
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M3 3l6 6M9 3 3 9"
                          stroke="currentColor"
                          stroke-width="1.5"
                          stroke-linecap="round"
                        ></path>
                      </svg>
                    } @else {
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 12 12"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M2.5 6.4 4.9 8.8 9.5 3.6"
                          stroke="currentColor"
                          stroke-width="1.5"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                        ></path>
                      </svg>
                    }
                  </span>
                }
                <span class="ui-awbc__step-text" dir="auto">
                  @if (stepLive(step)) {
                    <span class="ui-awbc__shine">{{ stepText(step) }}</span>
                  } @else {
                    {{ stepText(step) }}
                  }
                </span>
              </li>
            }
            @for (empty of workEmpties(); track empty) {
              <li class="ui-awbc__step" data-empty="" aria-hidden="true"></li>
            }
          </ol>
          @if (drawerOpen() === "agent") {
            <div
              class="ui-awbc__pop"
              data-side="below"
              [attr.data-leaving]="leaving() ? '' : null"
              role="region"
              [attr.aria-label]="agent().name + ' details'"
            >
              <div class="ui-awbc__pop-head">
                <span class="ui-awbc__avatar">
                  @if (done()) {
                    <span class="ui-awbc__mark" aria-hidden="true" data-person="">
                      @for (index of NINE; track index) {
                        <i data-on=""></i>
                      }
                    </span>
                  } @else {
                    <span class="ui-awbc__mark" aria-hidden="true">
                      @for (index of NINE; track index) {
                        <i
                          [attr.data-on]="markOn(index) ? '' : null"
                          [attr.style]="'animation-delay: ' + markDelay(index) + 'ms'"
                        ></i>
                      }
                    </span>
                  }
                </span>
                <span class="ui-awbc__pop-who">
                  <b>{{ agent().name }}</b>
                  @if (agent().subtitle) {
                    <span>{{ agent().subtitle }}</span>
                  }
                </span>
                <span class="ui-awbc__tag" [attr.data-state]="done() ? 'used' : 'on'">
                  {{ stateLabel() }}
                </span>
              </div>
              @if (agent().details?.length) {
                <dl class="ui-awbc__facts">
                  @for (row of agent().details ?? []; track row.label) {
                    <div>
                      <dt>{{ row.label }}</dt>
                      <dd>{{ row.value }}</dd>
                    </div>
                  }
                </dl>
              }
              <div class="ui-awbc__pop-run">
                <span class="ui-awbc__pop-label">What it does now</span>
                @if (recent().length) {
                  <ol class="ui-awbc__pop-steps">
                    @for (step of recent(); track step.id) {
                      <li [attr.data-live]="stepLive(step) ? '' : null">
                        <span class="ui-awbc__step-text">{{ stepText(step) }}</span>
                      </li>
                    }
                  </ol>
                } @else {
                  <span class="ui-awbc__pop-none">Waiting for a request</span>
                }
              </div>
            </div>
          }
        </div>

        <div class="ui-awbc__card ui-awbc__files" #filesCard>
          <div class="ui-awbc__files-head">
            <span class="ui-awbc__folder">
              <svg viewBox="0 0 32 26" aria-hidden="true">
                <defs>
                  <linearGradient [attr.id]="folderId('b')" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#3E9FDF"></stop>
                    <stop offset="1" stop-color="#2B88D2"></stop>
                  </linearGradient>
                  <linearGradient [attr.id]="folderId('f')" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stop-color="#74C9F9"></stop>
                    <stop offset="1" stop-color="#5BB6EE"></stop>
                  </linearGradient>
                </defs>
                <path [attr.d]="FOLDER_BODY" [attr.fill]="'url(#' + folderId('b') + ')'"></path>
                <rect
                  y="5"
                  width="32"
                  height="21"
                  rx="3.2"
                  [attr.fill]="'url(#' + folderId('f') + ')'"
                ></rect>
                <rect
                  x="0.6"
                  y="5.3"
                  width="30.8"
                  height="0.8"
                  rx="0.4"
                  fill="#fff"
                  opacity="0.28"
                ></rect>
                <rect y="21.2" width="32" height="0.7" fill="#fff" opacity="0.22"></rect>
                <rect y="22.8" width="32" height="0.7" fill="#fff" opacity="0.16"></rect>
              </svg>
            </span>
            <span class="ui-awbc__files-title">
              <b>Uploaded files</b>
              <span>{{ files().length }} file{{ files().length === 1 ? "" : "s" }}</span>
            </span>
          </div>
          <ul class="ui-awbc__file-list">
            @for (file of shownFiles(); track file.id) {
              @let key = "file:" + file.id;
              @let open = drawerOpen() === key;
              <li class="ui-awbc__file-item">
                <button
                  uiButton
                  unstyled
                  type="button"
                  class="ui-awbc__file"
                  data-awbc-trigger=""
                  [attr.data-on]="reading() === file.id ? '' : null"
                  [attr.aria-label]="file.name + ' – details'"
                  [attr.aria-expanded]="openId() === key"
                  (action)="toggle(key, $event.event)"
                >
                  <span [attr.class]="fileLogoClass(file)" aria-hidden="true">
                    @if (file.logo) {
                      <ng-container *ngTemplateOutlet="file.logo" />
                    } @else {
                      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path
                          d="M4 1.5h4.6L12 4.9v9.6H4z"
                          stroke="currentColor"
                          stroke-width="1.2"
                          stroke-linejoin="round"
                        ></path>
                        <path
                          d="M8.4 1.7V5h3.3"
                          stroke="currentColor"
                          stroke-width="1.2"
                          stroke-linejoin="round"
                        ></path>
                      </svg>
                    }
                  </span>
                  <span class="ui-awbc__file-name" dir="auto" [attr.title]="file.name">
                    {{ file.name }}
                  </span>
                  @if (file.meta) {
                    <span class="ui-awbc__file-meta">{{ file.meta }}</span>
                  }
                </button>
                @if (open) {
                  <div
                    class="ui-awbc__pop"
                    data-side="below"
                    [attr.data-leaving]="leaving() ? '' : null"
                    role="region"
                    [attr.aria-label]="file.name + ' details'"
                  >
                    <div class="ui-awbc__pop-head">
                      <span [attr.class]="fileLogoClass(file)" aria-hidden="true">
                        @if (file.logo) {
                          <ng-container *ngTemplateOutlet="file.logo" />
                        } @else {
                          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path
                              d="M4 1.5h4.6L12 4.9v9.6H4z"
                              stroke="currentColor"
                              stroke-width="1.2"
                              stroke-linejoin="round"
                            ></path>
                            <path
                              d="M8.4 1.7V5h3.3"
                              stroke="currentColor"
                              stroke-width="1.2"
                              stroke-linejoin="round"
                            ></path>
                          </svg>
                        }
                      </span>
                      <span class="ui-awbc__pop-who">
                        <b dir="auto">{{ file.name }}</b>
                        @if (file.meta) {
                          <span>{{ file.meta }}</span>
                        }
                      </span>
                    </div>
                    @if (file.details?.length) {
                      <dl class="ui-awbc__facts">
                        @for (row of file.details ?? []; track row.label) {
                          <div>
                            <dt>{{ row.label }}</dt>
                            <dd>{{ row.value }}</dd>
                          </div>
                        }
                      </dl>
                    }
                  </div>
                }
              </li>
            }
            @if (restFiles().length) {
              <li class="ui-awbc__file-item">
                <span class="ui-awbc__file-more">+{{ restFiles().length }} more</span>
              </li>
            }
          </ul>
        </div>

        <ul class="ui-awbc__tools" [attr.style]="toolGridStyle()">
          @for (tool of shownTools(); track tool.id) {
            @let key = "tool:" + tool.id;
            @let live = toolLive(tool);
            @let used = toolUsed(tool);
            @let open = drawerOpen() === key;
            @let here = toolStep(tool);
            <li>
              <div
                class="ui-awbc__card ui-awbc__tool"
                [attr.data-open]="openId() === key ? '' : null"
                #toolCard
              >
                <button
                  uiButton
                  unstyled
                  type="button"
                  class="ui-awbc__hit"
                  [attr.style]="HIT_STYLE"
                  data-awbc-trigger=""
                  [attr.aria-label]="tool.name + ' – details'"
                  [attr.aria-expanded]="openId() === key"
                  (action)="toggle(key, $event.event)"
                ></button>
                <div class="ui-awbc__tool-head">
                  <span class="ui-awbc__tool-logo" aria-hidden="true">
                    @if (tool.logo) {
                      <ng-container *ngTemplateOutlet="tool.logo" />
                    } @else {
                      <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                        <path
                          d="M4 1.5h4.6L12 4.9v9.6H4z"
                          stroke="currentColor"
                          stroke-width="1.2"
                          stroke-linejoin="round"
                        ></path>
                        <path
                          d="M8.4 1.7V5h3.3"
                          stroke="currentColor"
                          stroke-width="1.2"
                          stroke-linejoin="round"
                        ></path>
                      </svg>
                    }
                  </span>
                  <span class="ui-awbc__tool-who">
                    <b dir="auto">{{ tool.name }}</b>
                    @if (tool.scope) {
                      <span dir="auto" [attr.title]="tool.scope">{{ tool.scope }}</span>
                    }
                  </span>
                  <span class="ui-awbc__tag" [attr.data-state]="toolState(live, used)">
                    {{ toolTag(live, used) }}
                  </span>
                </div>
                <p class="ui-awbc__tool-last" dir="auto">
                  <span class="ui-awbc__tool-what">
                    @if (live) {
                      <span class="ui-awbc__shine">{{ here?.label || "Working…" }}</span>
                    } @else {
                      {{ tool.last ?? "Nothing yet" }}
                    }
                  </span>
                  @if (tool.when) {
                    <span class="ui-awbc__tool-when">{{ tool.when }}</span>
                  }
                </p>
                @if (open) {
                  <div
                    class="ui-awbc__pop"
                    [attr.data-side]="placement().side"
                    [attr.data-align]="placement().align ?? null"
                    [attr.data-leaving]="leaving() ? '' : null"
                    role="region"
                    [attr.aria-label]="tool.name + ' details'"
                  >
                    <div class="ui-awbc__pop-head">
                      <span class="ui-awbc__tool-logo" aria-hidden="true">
                        @if (tool.logo) {
                          <ng-container *ngTemplateOutlet="tool.logo" />
                        } @else {
                          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path
                              d="M4 1.5h4.6L12 4.9v9.6H4z"
                              stroke="currentColor"
                              stroke-width="1.2"
                              stroke-linejoin="round"
                            ></path>
                            <path
                              d="M8.4 1.7V5h3.3"
                              stroke="currentColor"
                              stroke-width="1.2"
                              stroke-linejoin="round"
                            ></path>
                          </svg>
                        }
                      </span>
                      <span class="ui-awbc__pop-who">
                        <b dir="auto">{{ tool.name }}</b>
                        @if (tool.scope) {
                          <span>{{ tool.scope }}</span>
                        }
                      </span>
                      <span class="ui-awbc__tag" [attr.data-state]="toolState(live, used)">
                        {{ toolTag(live, used) }}
                      </span>
                    </div>
                    @if (tool.details?.length) {
                      <dl class="ui-awbc__facts">
                        @for (row of tool.details ?? []; track row.label) {
                          <div>
                            <dt>{{ row.label }}</dt>
                            <dd>{{ row.value }}</dd>
                          </div>
                        }
                      </dl>
                    }
                    <div class="ui-awbc__pop-run">
                      <span class="ui-awbc__pop-label">For this request</span>
                      @if (stepsFor(tool.id).length) {
                        <ol class="ui-awbc__pop-steps">
                          @for (step of stepsFor(tool.id); track step.id) {
                            <li [attr.data-live]="stepLive(step) ? '' : null">
                              <span class="ui-awbc__step-text">{{ stepText(step) }}</span>
                            </li>
                          }
                        </ol>
                      } @else {
                        <span class="ui-awbc__pop-none">Nothing yet</span>
                      }
                    </div>
                  </div>
                }
              </div>
            </li>
          }
          @if (restTools().length) {
            <li>
              <div class="ui-awbc__card ui-awbc__tool ui-awbc__more">
                <div class="ui-awbc__tool-head">
                  <span class="ui-awbc__more-logos" aria-hidden="true">
                    @for (tool of restTools(); track tool.id) {
                      <span class="ui-awbc__tool-logo">
                        @if (tool.logo) {
                          <ng-container *ngTemplateOutlet="tool.logo" />
                        } @else {
                          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
                            <path
                              d="M4 1.5h4.6L12 4.9v9.6H4z"
                              stroke="currentColor"
                              stroke-width="1.2"
                              stroke-linejoin="round"
                            ></path>
                            <path
                              d="M8.4 1.7V5h3.3"
                              stroke="currentColor"
                              stroke-width="1.2"
                              stroke-linejoin="round"
                            ></path>
                          </svg>
                        }
                      </span>
                    }
                  </span>
                  <span class="ui-awbc__tool-who">
                    <b>+{{ restTools().length }} more tools</b>
                  </span>
                </div>
                <p class="ui-awbc__tool-last">
                  <span class="ui-awbc__tool-what">{{ restToolNames() }}</span>
                </p>
              </div>
            </li>
          }
        </ul>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AgentWorkbench {
  readonly user = input.required<WorkbenchUser>();
  readonly agent = input.required<WorkbenchAgent>();
  readonly tools = input<WorkbenchTool[]>([]);
  readonly files = input<WorkbenchFile[]>([]);
  readonly steps = input<WorkbenchStep[]>([]);
  readonly reading = input<string>();
  readonly done = input(false);
  readonly title = input<string>();
  readonly className = input("");

  protected readonly HIT_STYLE = HIT_STYLE;
  protected readonly FOLDER_BODY = FOLDER_BODY;
  protected readonly NINE = NINE;
  protected readonly EIGHT = EIGHT;

  protected readonly openId = signal<string | null>(null);
  protected readonly leavingId = signal<string | null>(null);
  protected readonly photoFailed = signal(false);
  protected readonly placement = signal<{ side: "below" | "above"; align?: "end" }>({
    side: "below",
  });
  protected readonly geometry = signal<Geometry>(EMPTY_GEOMETRY);

  private readonly gradientId = `awbc-${++nextId}`;
  protected readonly workId = `awbc-work-${nextId}`;

  private readonly stageRef = viewChild<ElementRef<HTMLElement>>("stage");
  private readonly userRef = viewChild<ElementRef<HTMLElement>>("userCard");
  private readonly agentRef = viewChild<ElementRef<HTMLElement>>("agentCard");
  private readonly filesRef = viewChild<ElementRef<HTMLElement>>("filesCard");
  private readonly toolCards = viewChildren<ElementRef<HTMLElement>>("toolCard");

  private readonly triggers = new Map<string, HTMLElement>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private observer: ResizeObserver | null = null;
  private signature = "";

  protected readonly rootClass = computed(() => cn("ui-awbc", this.className()));
  protected readonly stateLabel = computed(() => (this.done() ? "Done" : "Working"));
  protected readonly shownTools = computed(() => {
    const tools = this.tools();
    return tools.length > TOOL_SLOTS ? tools.slice(0, TOOL_SLOTS - 1) : tools;
  });
  protected readonly restTools = computed(() => this.tools().slice(this.shownTools().length));
  protected readonly shownFiles = computed(() => this.files().slice(0, FILE_SLOTS));
  protected readonly restFiles = computed(() => this.files().slice(this.shownFiles().length));
  protected readonly recent = computed(() => this.steps().slice(-3).toReversed());
  protected readonly runningStep = computed(() => this.steps().find((step) => step.running));
  protected readonly activeAt = computed(() =>
    this.done() ? null : (this.runningStep()?.at ?? null),
  );
  protected readonly activeWire = computed(() => this.geometry().wires.find((wire) => wire.on));
  protected readonly drawerOpen = computed(() => this.openId() ?? this.leavingId());
  protected readonly leaving = computed(() => this.leavingId() !== null && this.openId() === null);
  protected readonly workEmpties = computed(() => {
    const rows = this.recent().length;
    return Array.from(
      { length: Math.max(0, 3 - rows - (rows === 0 ? 1 : 0)) },
      (_, index) => index,
    );
  });
  protected readonly restToolNames = computed(() =>
    this.restTools()
      .map((tool) => tool.name)
      .join(", ")
      .slice(0, 40),
  );
  private readonly markHash = computed(() => {
    let hash = 0;
    for (const character of this.agent().id ?? "") {
      hash = (hash * 31 + character.charCodeAt(0)) | 0;
    }
    return hash;
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterRenderEffect(() => {
      this.activeAt();
      this.shownTools();
      this.measure();
      this.ensureObserver();
    });
    destroyRef.onDestroy(() => {
      clearTimeout(this.timer);
      this.observer?.disconnect();
    });
  }

  protected markOn(index: number): boolean {
    return index === 4 || ((this.markHash() >>> index) & 1) === 1;
  }

  protected markDelay(index: number): number {
    return (Math.floor(index / 3) + (index % 3)) * 120;
  }

  protected folderId(part: "b" | "f"): string {
    return `ui-awbc-folder-${this.gradientId}-${part}`;
  }

  protected lightDash(index: number, wire: Wire): string {
    return `${round((index + 1) * wire.length * 0.0875)}, ${round(wire.length * 2.4)}`;
  }

  protected fileLogoClass(file: WorkbenchFile): string {
    return cn("ui-awbc__file-logo", file.logo ? undefined : "ui-awbc__file-icon");
  }

  protected toolGridStyle(): string {
    const shown = this.shownTools().length;
    return shown > 2
      ? `grid-template-columns: repeat(${shown}, minmax(0px, 1fr));`
      : `grid-template-columns: repeat(${Math.max(shown, 1)}, ${CARD_TOOL_WIDTH}px);`;
  }

  protected stepLive(step: WorkbenchStep): boolean {
    return !this.done() && (step.running === true || step.state === "running");
  }

  protected stepText(step: WorkbenchStep): string {
    return step.label || (this.done() ? "Done" : "Working…");
  }

  protected toolStep(tool: WorkbenchTool): WorkbenchStep | undefined {
    return this.steps().find((step) => step.at === tool.id);
  }

  protected toolLive(tool: WorkbenchTool): boolean {
    return !this.done() && (tool.running === true || this.runningStep()?.at === tool.id);
  }

  protected toolUsed(tool: WorkbenchTool): boolean {
    return !this.toolLive(tool) && this.toolStep(tool) !== undefined;
  }

  protected toolTag(live: boolean, used: boolean): string {
    return live ? "Calling" : used ? "Used" : "Ready";
  }

  protected toolState(live: boolean, used: boolean): string | null {
    return live ? "on" : used ? "used" : null;
  }

  protected stepsFor(id: string): WorkbenchStep[] {
    return this.steps().filter((step) => step.at === id);
  }

  protected toggle(id: string, event: Event | undefined): void {
    const element = event?.currentTarget instanceof HTMLElement ? event.currentTarget : null;
    if (element) this.triggers.set(id, element);
    if (this.openId() === id) {
      this.close(id);
      return;
    }
    if (element) {
      const rect = element.getBoundingClientRect();
      this.placement.set({
        side: rect.bottom + 240 > window.innerHeight ? "above" : "below",
        align: rect.left > window.innerWidth * 0.55 ? "end" : undefined,
      });
    } else {
      this.placement.set({ side: "below", align: undefined });
    }
    this.leavingId.set(null);
    this.openId.set(id);
  }

  private close(id: string | null): void {
    if (!id) return;
    this.openId.set(null);
    this.leavingId.set(id);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.leavingId.set(null);
      this.timer = undefined;
    }, DRAWER_LEAVE);
  }

  protected onDocumentPointerdown(event: PointerEvent): void {
    const id = this.openId();
    if (!id) return;
    const target = event.target;
    if (!(target instanceof Node)) return;
    const trigger = this.triggers.get(id);
    if (trigger?.contains(target)) return;
    const drawer = document.querySelector(".ui-awbc__pop");
    if (drawer?.contains(target)) return;
    this.close(id);
  }

  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    const id = this.openId();
    if (!id) return;
    this.close(id);
    this.triggers.get(id)?.focus();
  }

  private ensureObserver(): void {
    if (this.observer || typeof ResizeObserver === "undefined") return;
    this.observer = new ResizeObserver(() => this.measure());
    for (const ref of [
      this.stageRef(),
      this.userRef(),
      this.agentRef(),
      this.filesRef(),
      ...this.toolCards(),
    ]) {
      const element = ref?.nativeElement;
      if (element) this.observer.observe(element);
    }
  }

  private measure(): void {
    const stage = this.stageRef()?.nativeElement;
    if (!stage) return;
    const base = stage.getBoundingClientRect();
    if (base.width < 1 || base.height < 1) return;

    const box = (element: HTMLElement | null): Box | null => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      if (rect.width < 1) return null;
      return {
        left: rect.left - base.left,
        top: rect.top - base.top,
        right: rect.right - base.left,
        bottom: rect.bottom - base.top,
        width: rect.width,
        height: rect.height,
        cx: rect.left - base.left + rect.width / 2,
        cy: rect.top - base.top + rect.height / 2,
      };
    };

    const wires: Wire[] = [];
    const ports: Port[] = [];
    const horizontal = (from: Box, to: Box, on: boolean, id: string) => {
      const y = round((from.cy + to.cy) / 2);
      const x1 = round(from.right);
      const x2 = round(to.left);
      wires.push({ d: `M${x1} ${y}H${x2}`, length: Math.abs(x2 - x1), on });
      ports.push({ id: `${id}-from`, x: x1, y, on }, { id: `${id}-to`, x: x2, y, on });
    };

    const userBox = box(this.userRef()?.nativeElement ?? null);
    const agentBox = box(this.agentRef()?.nativeElement ?? null);
    const filesBox = box(this.filesRef()?.nativeElement ?? null);
    const activeAt = this.activeAt();

    if (userBox && agentBox) horizontal(userBox, agentBox, activeAt === "user", "user-agent");
    if (agentBox && filesBox) horizontal(agentBox, filesBox, activeAt === "files", "agent-files");

    if (agentBox) {
      this.shownTools().forEach((tool, index) => {
        const target = box(this.toolCards()[index]?.nativeElement ?? null);
        if (!target) return;
        const on = tool.id === activeAt;
        const inset = agentBox.width * 0.25;
        const source = round(
          Math.min(
            Math.max(target.cx, agentBox.left + inset),
            agentBox.left + agentBox.width - inset,
          ),
        );
        const bottom = round(agentBox.bottom);
        const top = round(target.top);
        const middle = round((agentBox.bottom + target.top) / 2);
        const dx = target.cx - source;
        const radius = Math.min(10, Math.abs(dx) / 2, (target.top - agentBox.bottom) / 4);
        let d: string;
        let length: number;
        if (Math.abs(dx) < 1 || target.top <= agentBox.bottom) {
          d = `M${source} ${bottom}V${top}`;
          length = top - bottom;
        } else {
          const direction = dx > 0 ? 1 : -1;
          const targetX = round(target.cx);
          d =
            `M${source} ${bottom}V${round(middle - radius)}` +
            `Q${source} ${middle} ${round(source + direction * radius)} ${middle}` +
            `H${round(targetX - direction * radius)}` +
            `Q${targetX} ${middle} ${targetX} ${round(middle + radius)}` +
            `V${top}`;
          length = top - bottom + Math.abs(dx);
        }
        wires.push({ d, length, on });
        ports.push(
          { id: `tool-${tool.id}-from`, x: source, y: bottom, on },
          { id: `tool-${tool.id}-to`, x: round(target.cx), y: top, on },
        );
      });
    }

    const next: Geometry = {
      width: round(base.width),
      height: round(base.height),
      wires,
      ports,
    };
    const key = JSON.stringify(next);
    if (key === this.signature) return;
    this.signature = key;
    this.geometry.set(next);
  }
}
