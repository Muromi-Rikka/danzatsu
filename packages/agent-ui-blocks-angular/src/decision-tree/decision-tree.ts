import { NgTemplateOutlet } from "@angular/common";
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { Button as UiButton } from "@ui-sdk/angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/decision-tree/decision-tree.css";

export interface DecisionNote {
  text: string;
  note?: string;
  source?: string;
}

export type DecisionText = string | DecisionNote | (string | DecisionNote)[];

export interface DecisionAsk {
  question: string;
  options: DecisionOption[];
}

export interface DecisionOption {
  label: string;
  effects?: DecisionText[];
  pick?: boolean;
  icon?: TemplateRef<unknown>;
  apps?: (TemplateRef<unknown> | undefined)[];
  next?: DecisionAsk;
}

export type DecisionRisk = "high" | "medium" | "low";

export interface Decision {
  id: string;
  question: string;
  context?: string;
  agent: string;
  model?: string;
  icon?: TemplateRef<unknown>;
  risk?: DecisionRisk;
  options: DecisionOption[];
}

export type DecisionChoice =
  | {
      index: number;
      option: DecisionOption;
      followUp?: { index: number; option: DecisionOption };
    }
  | { other: string };

export interface DecisionTreeHandle {
  hover: (index: number | null) => void;
  choose: (index: number) => void;
  setOther: (text: string) => void;
  send: () => void;
  next: () => void;
  previous: () => void;
  peek: (index: number | null) => void;
}

export type DecisionChoose = (
  decision: Decision,
  choice: DecisionChoice,
) => string | void | Promise<string | void>;

export interface DecisionTreeProps {
  decisions: Decision[];
  onChoose?: DecisionChoose;
  allowOther?: boolean;
  title?: string;
  className?: string;
}

const RISK_LABEL: Record<DecisionRisk, string> = {
  high: "High risk",
  medium: "Medium risk",
  low: "Low risk",
};

const GROUP_LABEL = "How should the agent go on?";
const NUMBER = new Intl.NumberFormat("en-US");
const RESOLVE_PICK_MS = 1500;
const RESOLVE_OTHER_MS = 2600;
const ANSWER_MS = 700;
const LEAVE_MS = 280;
const PRESS_MS = 220;
const NARROW_AT = 640;

interface Picked {
  id: string;
  i: number;
  j?: number;
  other?: string;
  answer?: string;
  leaving?: boolean;
}

interface PathGeo {
  id: string;
  kind: "branch" | "leaf" | "sub" | "out";
  b: number;
  s?: number;
  d: string;
}

interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
  h: number;
}

interface EffectPiece {
  text: string;
  note?: DecisionNote;
  index?: number;
}

function initial(agent: string): string {
  return (agent.match(/[\p{L}\p{N}]/u)?.[0] ?? "").toUpperCase() || "AI";
}

function agentName(agent: string): string {
  return agent.trim() || "Agent";
}

function prefersReduced(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** All flagged notes of a decision, in render order. */
function decisionNotes(decision: Decision): DecisionNote[] {
  const tokens: DecisionNote[] = [];
  for (const option of decision.options) {
    const effects = option.next
      ? option.next.options.flatMap((sub) => sub.effects ?? [])
      : (option.effects ?? []);
    for (const effect of effects) {
      if (typeof effect === "string") continue;
      if (Array.isArray(effect)) {
        for (const part of effect) if (typeof part !== "string") tokens.push(part);
      } else {
        tokens.push(effect);
      }
    }
  }
  return tokens;
}

function wideWire(x1: number, y1: number, x2: number, y2: number): string {
  const diff = y2 - y1;
  if (Math.abs(diff) < 2) return `M${x1} ${y1}H${x2}`;
  const mid = Math.round(x1 + (x2 - x1) / 2);
  const radius = Math.min(8, Math.abs(diff) / 2, (x2 - x1) / 2);
  const down = Math.sign(diff);
  return (
    `M${x1} ${y1}H${mid - radius}` +
    `Q${mid} ${y1} ${mid} ${y1 + down * radius}` +
    `V${y2 - down * radius}` +
    `Q${mid} ${y2} ${mid + radius} ${y2}H${x2}`
  );
}

function narrowWire(x1: number, y1: number, x2: number, y2: number): string {
  if (x2 - x1 < 2) return `M${x1} ${y1}V${y2}`;
  const radius = Math.min(8, (y2 - y1) / 2, (x2 - x1) / 2);
  return `M${x1} ${y1}V${y2 - radius}Q${x1} ${y2} ${x1 + radius} ${y2}H${x2}`;
}

let nextTipId = 0;

@Component({
  selector: "dz-decision-tree",
  imports: [NgTemplateOutlet, UiButton],
  exportAs: "dzDecisionTree",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      #root
      [attr.class]="rootClass()"
      tabindex="-1"
      (keydown)="onKeyDown($event)"
      (mousedown)="onMouseDown($event)"
    >
      <header class="ui-dctc__head">
        <span class="ui-dctc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="3.5" cy="8" r="2" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="12.5" cy="3.5" r="2" stroke="currentColor" strokeWidth="1.4" />
            <circle cx="12.5" cy="12.5" r="2" stroke="currentColor" strokeWidth="1.4" />
            <path
              d="M5.5 8H7.5C8.3 8 8.5 7.6 8.5 6.8V5C8.5 4 9 3.5 10 3.5H10.5M8.5 8.2V11C8.5 12 9 12.5 10 12.5H10.5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.4"
            />
          </svg>
        </span>
        <span class="ui-dctc__heading" [attr.title]="titleText()">{{ titleText() }}</span>
        <span class="ui-dctc__count">{{ countText() }}</span>
        @if (current() && pending().length > 1) {
          <span class="ui-dctc__pager" [attr.aria-label]="pagerLabel()">
            <span class="ui-dctc__dots" aria-hidden="true">
              @for (dot of pagerDots(); track dot.key) {
                <span [attr.data-on]="dot.on ? '' : null"></span>
              }
            </span>
            <span class="ui-dctc__of">
              {{ NUMBER.format(shown() + 1) }} of {{ NUMBER.format(pending().length) }}
            </span>
          </span>
        }
      </header>

      <div #body class="ui-dctc__body" [attr.data-narrow]="narrow() ? '' : null">
        @if (current(); as decision) {
          <div
            #tree
            class="ui-dctc__tree"
            [attr.data-picked]="active() ? '' : null"
            [attr.data-final]="isFinal() ? '' : null"
            [attr.data-leaving]="active()?.leaving ? '' : null"
          >
            <svg
              class="ui-dctc__links"
              [attr.width]="size().w"
              [attr.height]="size().h"
              aria-hidden="true"
            >
              @for (path of paths(); track path.id) {
                <path
                  pathLength="1"
                  [attr.d]="path.d"
                  class="ui-dctc__link"
                  [attr.data-kind]="path.kind"
                  [attr.data-pick]="pathPick(path) ? '' : null"
                  [attr.data-hot]="pathHot(path) ? '' : null"
                  [attr.data-dim]="dimRow(path.b) ? '' : null"
                  [attr.data-soft]="pathSoft(path) ? '' : null"
                  [attr.data-live]="path.s !== undefined && liveRow(path.b) ? '' : null"
                  [attr.style]="pathStyle(path)"
                />
              }
            </svg>

            <div class="ui-dctc__root">
              @if (decision.risk === "high" || decision.risk === "medium") {
                <span class="ui-dctc__risk" [attr.data-risk]="decision.risk">
                  {{ RISK_LABEL[decision.risk] }}
                </span>
              }
              <div class="ui-dctc__who">
                <span class="ui-dctc__avatar" aria-hidden="true">
                  @if (decision.icon) {
                    <ng-container *ngTemplateOutlet="decision.icon" />
                  } @else {
                    {{ initial(decision.agent) }}
                  }
                </span>
                <span class="ui-dctc__meta">
                  <span class="ui-dctc__agent" dir="auto" [attr.title]="decision.agent">
                    {{ decision.agent }}
                  </span>
                  @if (decision.model) {
                    <span class="ui-dctc__model" [attr.title]="decision.model">
                      {{ decision.model }}
                    </span>
                  }
                </span>
              </div>
              <h3 class="ui-dctc__q" dir="auto">{{ decision.question }}</h3>
              @if (decision.context) {
                <p class="ui-dctc__context" dir="auto">{{ decision.context }}</p>
              }
            </div>

            <ng-template #effects let-list>
              <span class="ui-dctc__lines">
                @for (effect of list; track $index) {
                  <span class="ui-dctc__effect" dir="auto">
                    @for (piece of effectPieces(effect); track $index) {
                      @if (piece.note) {
                        <mark
                          class="ui-dctc__flag"
                          tabindex="0"
                          [attr.data-on]="noteOn(piece.index) ? '' : null"
                          [attr.aria-label]="piece.text + ' – the agent is unsure'"
                          [attr.aria-describedby]="noteOn(piece.index) ? tipId : null"
                          (mouseenter)="enterNote(piece.index)"
                          (mouseleave)="leaveNote(piece.index)"
                          (focus)="focusNote(piece.index)"
                          (blur)="blurNote(piece.index)"
                          >{{ piece.text }}</mark
                        >
                      } @else {
                        <span>{{ piece.text }}</span>
                      }
                    }
                  </span>
                }
              </span>
            </ng-template>

            <div class="ui-dctc__branches" role="group" [attr.aria-label]="GROUP_LABEL">
              @for (option of decision.options; track $index) {
                @let at = $index;
                <div
                  class="ui-dctc__row"
                  [attr.style]="cssText({ '--i': at })"
                  [attr.data-dim]="dimRow(at) ? '' : null"
                  (mouseenter)="onRowEnter(at)"
                  (mouseleave)="onRowLeave(at)"
                >
                  <button
                    uiButton
                    type="button"
                    [attr.class]="'ui-dctc__opt'"
                    [attr.data-pick]="option.pick ? '' : null"
                    [attr.data-hot]="hotRow(at) ? '' : null"
                    [attr.data-pressed]="pressed() === 'opt:' + at ? '' : null"
                    [disabled]="active() !== null"
                    [attr.aria-keyshortcuts]="at < 9 ? shortcut(at) : null"
                    [attr.aria-label]="optionLabel(option)"
                    (click)="choose(at)"
                  >
                    <kbd class="ui-dctc__kbd" [attr.data-off]="at > 8 ? '' : null">{{
                      at + 1
                    }}</kbd>
                    <span class="ui-dctc__label">
                      @if (option.icon) {
                        <span class="ui-dctc__icon" aria-hidden="true">
                          <ng-container *ngTemplateOutlet="option.icon" />
                        </span>
                      }
                      <span class="ui-dctc__label-text" dir="auto">{{ option.label }}</span>
                    </span>
                    @if (option.pick) {
                      <span class="ui-dctc__pick">Agent's pick</span>
                    }
                  </button>

                  @if (option.next; as sub) {
                    <div
                      class="ui-dctc__sub"
                      [attr.data-live]="liveRow(at) ? '' : null"
                      [attr.data-asking]="liveRow(at) && awaiting() ? '' : null"
                    >
                      <div class="ui-dctc__subq" dir="auto">
                        {{ sub.question }}
                        <span class="ui-dctc__more">{{ sub.options.length }} options</span>
                      </div>
                      <div class="ui-dctc__subopts" role="group" [attr.aria-label]="sub.question">
                        @for (subOption of sub.options; track $index) {
                          @let subAt = $index;
                          @let enabled = liveRow(at) && awaiting() !== undefined;
                          <button
                            uiButton
                            type="button"
                            [attr.class]="'ui-dctc__sopt'"
                            [attr.data-pick]="option.pick && subOption.pick ? '' : null"
                            [attr.data-hot]="hotSub(at, subAt) ? '' : null"
                            [attr.data-soft]="softSub(at, subAt) ? '' : null"
                            [attr.data-pressed]="
                              pressed() === 'sopt:' + at + ':' + subAt ? '' : null
                            "
                            [attr.style]="cssText({ '--j': subAt })"
                            [disabled]="!enabled"
                            [attr.tabindex]="enabled ? null : -1"
                            [attr.aria-keyshortcuts]="enabled ? shortcut(subAt) : null"
                            [attr.aria-label]="subOptionLabel(option, subOption)"
                            (mouseenter)="onSubEnter(at, subAt, enabled)"
                            (mouseleave)="onSubLeave(enabled)"
                            (click)="choose(subAt)"
                          >
                            <span class="ui-dctc__sopt-top">
                              @if (enabled) {
                                <kbd class="ui-dctc__kbd">{{ subAt + 1 }}</kbd>
                              }
                              <span class="ui-dctc__label">
                                @if (subOption.icon) {
                                  <span class="ui-dctc__icon" aria-hidden="true">
                                    <ng-container *ngTemplateOutlet="subOption.icon" />
                                  </span>
                                }
                                <span class="ui-dctc__label-text" dir="auto">
                                  {{ subOption.label }}
                                </span>
                              </span>
                              @if (option.pick && subOption.pick) {
                                <span class="ui-dctc__pick">Agent's pick</span>
                              }
                            </span>
                            @if (
                              (subOption.effects ?? []).length || (subOption.apps ?? []).length
                            ) {
                              <span class="ui-dctc__sopt-effects">
                                @if ((subOption.effects ?? []).length) {
                                  <ng-container
                                    *ngTemplateOutlet="
                                      effects;
                                      context: { $implicit: subOption.effects ?? [] }
                                    "
                                  />
                                }
                                @if ((subOption.apps ?? []).length) {
                                  <span class="ui-dctc__apps" aria-hidden="true">
                                    @for (app of subOption.apps ?? []; track $index) {
                                      <span class="ui-dctc__app">
                                        <ng-container *ngTemplateOutlet="app" />
                                      </span>
                                    }
                                  </span>
                                }
                              </span>
                            }
                          </button>
                        }
                      </div>
                    </div>
                  } @else if ((option.effects ?? []).length || (option.apps ?? []).length) {
                    <div class="ui-dctc__leaf">
                      @if ((option.effects ?? []).length) {
                        <ng-container
                          *ngTemplateOutlet="effects; context: { $implicit: option.effects ?? [] }"
                        />
                      }
                      @if ((option.apps ?? []).length) {
                        <span class="ui-dctc__apps" aria-hidden="true">
                          @for (app of option.apps ?? []; track $index) {
                            <span class="ui-dctc__app">
                              <ng-container *ngTemplateOutlet="app" />
                            </span>
                          }
                        </span>
                      }
                    </div>
                  }
                </div>
              }

              @if (allowOther()) {
                <div
                  class="ui-dctc__row"
                  [attr.style]="cssText({ '--i': otherIndex() })"
                  [attr.data-dim]="dimRow(otherIndex()) ? '' : null"
                  (mouseenter)="onRowEnter(otherIndex())"
                  (mouseleave)="onRowLeave(otherIndex())"
                >
                  <div
                    class="ui-dctc__opt"
                    data-other=""
                    [attr.data-open]="
                      otherOpen() || (active() && active()!.other !== undefined) ? '' : null
                    "
                    [attr.data-hot]="hotRow(otherIndex()) ? '' : null"
                  >
                    @if (active(); as picked) {
                      @if (picked.other !== undefined) {
                        <span class="ui-dctc__said" dir="auto">{{ picked.other }}</span>
                      } @else if (otherOpen()) {
                        <div class="ui-dctc__grow">
                          <span class="ui-dctc__mirror" aria-hidden="true">
                            {{ other() || "Tell the agent what to do instead…" }}&#8203;
                          </span>
                          <textarea
                            class="ui-dctc__input"
                            rows="2"
                            [attr.placeholder]="'Tell the agent what to do instead…'"
                            [attr.aria-label]="otherLabel(decision)"
                            [value]="other()"
                            (input)="onOtherInput($event)"
                            (keydown)="onOtherKeyDown($event)"
                          ></textarea>
                        </div>
                      } @else {
                        <button
                          uiButton
                          type="button"
                          [attr.class]="'ui-dctc__other'"
                          [attr.data-pressed]="pressed() === 'other' ? '' : null"
                          [disabled]="true"
                          [attr.aria-keyshortcuts]="
                            otherIndex() < 9 ? shortcut(otherIndex()) : null
                          "
                          (click)="choose(otherIndex())"
                        >
                          <kbd class="ui-dctc__kbd" [attr.data-off]="otherIndex() > 8 ? '' : null">
                            {{ otherIndex() + 1 }}
                          </kbd>
                          <span class="ui-dctc__label">Other…</span>
                        </button>
                      }
                    } @else if (otherOpen()) {
                      <div class="ui-dctc__grow">
                        <span class="ui-dctc__mirror" aria-hidden="true">
                          {{ other() || "Tell the agent what to do instead…" }}&#8203;
                        </span>
                        <textarea
                          class="ui-dctc__input"
                          rows="2"
                          [attr.placeholder]="'Tell the agent what to do instead…'"
                          [attr.aria-label]="otherLabel(decision)"
                          [value]="other()"
                          (input)="onOtherInput($event)"
                          (keydown)="onOtherKeyDown($event)"
                        ></textarea>
                      </div>
                    } @else {
                      <button
                        uiButton
                        type="button"
                        [attr.class]="'ui-dctc__other'"
                        [attr.data-pressed]="pressed() === 'other' ? '' : null"
                        [attr.aria-keyshortcuts]="otherIndex() < 9 ? shortcut(otherIndex()) : null"
                        (click)="choose(otherIndex())"
                      >
                        <kbd class="ui-dctc__kbd" [attr.data-off]="otherIndex() > 8 ? '' : null">
                          {{ otherIndex() + 1 }}
                        </kbd>
                        <span class="ui-dctc__label">Other…</span>
                      </button>
                    }
                  </div>
                </div>
              }
            </div>

            @if (isFinal() && active(); as picked) {
              <div
                #out
                class="ui-dctc__out"
                [attr.data-kind]="picked.other === undefined ? 'approved' : 'replied'"
                [attr.style]="outStyle()"
              >
                @if (picked.other === undefined) {
                  <span class="ui-dctc__out-head">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M5 14L8.5 17.5L19 6.5"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                      />
                    </svg>
                    Approved <span class="ui-dctc__running">· running</span>
                  </span>
                } @else {
                  <span class="ui-dctc__out-head">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M5 14L8.5 17.5L19 6.5"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                      />
                    </svg>
                    Sent to the {{ agentName(decision.agent).toLowerCase() }}
                  </span>
                  @if (picked.answer) {
                    <span class="ui-dctc__answer">{{ picked.answer }}</span>
                  } @else {
                    <span class="ui-dctc__typing" [attr.aria-label]="decision.agent + ' is typing'">
                      <span></span><span></span><span></span>
                    </span>
                  }
                }
              </div>
            }
          </div>
        } @else {
          <div class="ui-dctc__empty">
            <span class="ui-dctc__empty-mark">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M18.9905 19H19M18.9905 19C18.3678 19.6175 17.2393 19.4637 16.4479 19.4637C15.4765 19.4637 15.0087 19.6537 14.3154 20.347C13.7251 20.9374 12.9337 22 12 22C11.0663 22 10.2749 20.9374 9.68457 20.347C8.99128 19.6537 8.52349 19.4637 7.55206 19.4637C6.76068 19.4637 5.63218 19.6175 5.00949 19C4.38181 18.3776 4.53628 17.2444 4.53628 16.4479C4.53628 15.4414 4.31616 14.9786 3.59938 14.2618C2.53314 13.1956 2.00002 12.6624 2 12C2.00001 11.3375 2.53312 10.8044 3.59935 9.73817C4.2392 9.09832 4.53628 8.46428 4.53628 7.55206C4.53628 6.76065 4.38249 5.63214 5 5.00944C5.62243 4.38178 6.7556 4.53626 7.55208 4.53626C8.46427 4.53626 9.09832 4.2392 9.73815 3.59937C10.8044 2.53312 11.3375 2 12 2C12.6625 2 13.1956 2.53312 14.2618 3.59937C14.9015 4.23907 15.5355 4.53626 16.4479 4.53626C17.2393 4.53626 18.3679 4.38247 18.9906 5C19.6182 5.62243 19.4637 6.75559 19.4637 7.55206C19.4637 8.55858 19.6839 9.02137 20.4006 9.73817C21.4669 10.8044 22 11.3375 22 12C22 12.6624 21.4669 13.1956 20.4006 14.2618C19.6838 14.9786 19.4637 15.4414 19.4637 16.4479C19.4637 17.2444 19.6182 18.3776 18.9905 19Z"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
                <path
                  d="M9 12.8929C9 12.8929 10.2 13.5447 10.8 14.5C10.8 14.5 12.6 10.75 15 9.5"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.6"
                />
              </svg>
            </span>
            <b>All decided</b>
            <span>New decisions from your agents show up here.</span>
          </div>
        }

        @if (note(); as entry) {
          <div
            #tip
            [attr.id]="tipId"
            role="tooltip"
            class="ui-dctc__tip"
            [attr.data-side]="tipSide()"
          >
            <span class="ui-dctc__tip-head">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" aria-hidden="true">
                <path
                  d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                />
                <path
                  d="M12 9V13"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                />
                <path
                  d="M12 16.8V17"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.4"
                />
              </svg>
              Agent's note
            </span>
            <p>{{ entry.note }}</p>
            @if (entry.source) {
              <span class="ui-dctc__tip-source">{{ entry.source }}</span>
            }
          </div>
        }

        @if (current() && awaiting(); as followUp) {
          <p class="ui-dctc__hint" aria-hidden="true">
            Then <kbd class="ui-dctc__kbd">1</kbd>–<kbd class="ui-dctc__kbd">{{
              stepLimit(followUp.options.length)
            }}</kbd>
          </p>
        }

        @if (current() && !active()) {
          <p class="ui-dctc__hint" aria-hidden="true">
            Pick a branch <kbd class="ui-dctc__kbd">1</kbd>–<kbd class="ui-dctc__kbd">{{
              hintMax()
            }}</kbd>
            @if (pending().length > 1) {
              <span>·</span> next <kbd class="ui-dctc__kbd">→</kbd>
            }
          </p>
        }
      </div>

      <div class="ui-dctc__sr" aria-live="polite" aria-atomic="true">{{ live() }}</div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DecisionTree {
  readonly decisions = input.required<Decision[]>();
  readonly onChoose = input<DecisionChoose | undefined>();
  readonly allowOther = input(true);
  readonly title = input("Decisions");
  readonly className = input("");

  protected readonly tipId = `dz-dctc-${nextTipId++}-tip`;
  protected readonly NUMBER = NUMBER;
  protected readonly GROUP_LABEL = GROUP_LABEL;
  protected readonly RISK_LABEL = RISK_LABEL;

  private readonly root = viewChild<ElementRef<HTMLDivElement>>("root");
  private readonly tree = viewChild<ElementRef<HTMLDivElement>>("tree");
  private readonly body = viewChild<ElementRef<HTMLDivElement>>("body");
  private readonly tip = viewChild<ElementRef<HTMLDivElement>>("tip");
  private readonly out = viewChild<ElementRef<HTMLDivElement>>("out");

  protected readonly done = signal<Record<string, boolean>>({});
  protected readonly cursor = signal(0);
  protected readonly picked = signal<Picked | null>(null);
  protected readonly hot = signal<number | null>(null);
  protected readonly tipHover = signal<number | null>(null);
  protected readonly tipKey = signal<number | null>(null);
  protected readonly pressed = signal<string | null>(null);
  protected readonly otherOpen = signal(false);
  protected readonly other = signal("");
  protected readonly live = signal("");
  protected readonly narrow = signal(false);
  protected readonly paths = signal<PathGeo[]>([]);
  protected readonly size = signal({ w: 0, h: 0 });
  protected readonly tipSide = signal<string | null>(null);
  protected readonly outStyle = signal("");

  private readonly keys = computed(() => {
    const keyed = new Map<Decision, string>();
    const seen = new Map<string, number>();
    for (const decision of this.decisions()) {
      const repeat = seen.get(decision.id) ?? 0;
      seen.set(decision.id, repeat + 1);
      keyed.set(decision, repeat ? `${decision.id}#${repeat}` : decision.id);
    }
    return keyed;
  });
  protected readonly pending = computed(() => {
    const done = this.done();
    return this.decisions().filter((decision) => !done[this.keyOf(decision)]);
  });
  protected readonly shown = computed(() => Math.min(this.cursor(), this.pending().length - 1));
  protected readonly current = computed<Decision | undefined>(() => {
    const at = this.shown();
    return at >= 0 ? this.pending()[at] : undefined;
  });
  protected readonly currentKey = computed(() => {
    const decision = this.current();
    return decision ? this.keyOf(decision) : "";
  });
  protected readonly active = computed<Picked | null>(() => {
    const record = this.picked();
    return record && record.id === this.currentKey() ? record : null;
  });
  protected readonly awaiting = computed<DecisionAsk | undefined>(() => {
    const record = this.active();
    if (!record || record.other !== undefined || record.j !== undefined) return undefined;
    return this.current()?.options[record.i]?.next;
  });
  protected readonly isFinal = computed(() => Boolean(this.active()) && !this.awaiting());
  protected readonly noteIndexes = computed(() => {
    const map = new Map<DecisionNote, number>();
    const decision = this.current();
    if (!decision) return map;
    let index = 0;
    for (const option of decision.options) {
      const effects = option.next
        ? option.next.options.flatMap((sub) => sub.effects ?? [])
        : (option.effects ?? []);
      for (const effect of effects) {
        if (typeof effect === "string") continue;
        if (Array.isArray(effect)) {
          for (const part of effect) if (typeof part !== "string") map.set(part, index++);
        } else {
          map.set(effect, index++);
        }
      }
    }
    return map;
  });
  protected readonly notes = computed(() => {
    const decision = this.current();
    return decision ? decisionNotes(decision) : [];
  });
  protected readonly tipIndex = computed(() => this.tipHover() ?? this.tipKey());
  protected readonly noteVisible = computed(
    () => this.tipIndex() !== null && (!this.active() || Boolean(this.awaiting())),
  );
  protected readonly note = computed<DecisionNote | undefined>(() => {
    const at = this.tipIndex();
    return at === null || !this.noteVisible() ? undefined : this.notes()[at];
  });
  protected readonly rootClass = computed(() => cn("ui-dctc", this.className()));
  protected readonly titleText = computed(() => this.title());
  protected readonly countText = computed(() =>
    this.pending().length
      ? `${NUMBER.format(this.pending().length)} waiting for you`
      : `${NUMBER.format(this.decided())} of ${NUMBER.format(this.decisions().length)} decided`,
  );
  protected readonly pagerLabel = computed(
    () => `Decision ${NUMBER.format(this.shown() + 1)} of ${NUMBER.format(this.pending().length)}`,
  );
  protected readonly pagerSkip = computed(() =>
    Math.max(0, Math.min(this.shown() - 3, this.pending().length - 8)),
  );
  protected readonly pagerDots = computed(() => {
    const skip = this.pagerSkip();
    return this.pending()
      .slice(skip, skip + 8)
      .map((decision, at) => ({ key: this.keyOf(decision), on: skip + at === this.shown() }));
  });
  protected readonly otherIndex = computed(() =>
    this.current() ? this.current()!.options.length : 0,
  );
  protected readonly hintMax = computed(() =>
    Math.min(9, this.otherIndex() + (this.allowOther() ? 1 : 0)),
  );

  private readonly timers: number[] = [];
  private observer?: ResizeObserver;
  private focusOther = false;
  private growFrame = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      for (const timer of this.timers) window.clearTimeout(timer);
      cancelAnimationFrame(this.growFrame);
      this.observer?.disconnect();
    });
    afterRenderEffect(() => {
      this.tipIndex();
      this.currentKey();
      this.note();
      this.positionTip();
      this.sizeGrow();
      this.measurePaths();
    });
  }

  ngAfterViewInit(): void {
    const root = this.root()?.nativeElement;
    if (!root) return;
    const update = () => this.narrow.set(root.clientWidth < NARROW_AT);
    update();
    if (typeof ResizeObserver === "function") {
      this.observer = new ResizeObserver(update);
      this.observer.observe(root);
    }
  }

  ngAfterViewChecked(): void {
    if (!this.focusOther || !this.otherOpen()) return;
    const input = this.root()?.nativeElement.querySelector<HTMLTextAreaElement>(".ui-dctc__input");
    if (!input) return;
    this.focusOther = false;
    input.focus({ preventScroll: true });
  }

  protected keyOf(decision: Decision): string {
    return this.keys().get(decision) ?? decision.id;
  }

  protected decided(): number {
    return Object.keys(this.done()).length;
  }

  protected initial(agent: string): string {
    return initial(agent);
  }

  protected agentName(agent: string): string {
    return agentName(agent);
  }

  protected cssText(style: Record<string, string | number | undefined>): string {
    return cssText(style);
  }

  protected stepLimit(count: number): number {
    return Math.min(9, count);
  }

  protected shortcut(at: number): string {
    return String(at + 1);
  }

  protected optionLabel(option: DecisionOption): string {
    return `${option.label}${option.pick ? " – the agent's pick" : ""}`;
  }

  protected subOptionLabel(option: DecisionOption, subOption: DecisionOption): string {
    return `${subOption.label}${option.pick && subOption.pick ? " – the agent's pick" : ""}`;
  }

  protected otherLabel(decision: Decision): string {
    return `Your own instruction for the ${agentName(decision.agent).toLowerCase()} – Enter sends, Shift+Enter for a new line`;
  }

  protected effectPieces(effect: DecisionText): EffectPiece[] {
    const parts = typeof effect === "string" ? [effect] : Array.isArray(effect) ? effect : [effect];
    return parts.map((part) =>
      typeof part === "string"
        ? { text: part }
        : { text: part.text, note: part, index: this.noteIndexes().get(part) },
    );
  }

  protected noteOn(index: number | undefined): boolean {
    return index !== undefined && this.tipIndex() === index && this.noteVisible();
  }

  protected enterNote(index: number | undefined): void {
    if (index !== undefined) this.tipHover.set(index);
  }

  protected leaveNote(index: number | undefined): void {
    if (index !== undefined) this.tipHover.update((value) => (value === index ? null : value));
  }

  protected focusNote(index: number | undefined): void {
    if (index !== undefined) this.tipKey.set(index);
  }

  protected blurNote(index: number | undefined): void {
    if (index !== undefined) this.tipKey.update((value) => (value === index ? null : value));
  }

  protected dimRow(at: number): boolean {
    const active = this.active();
    return active ? active.i !== at : this.hot() !== null && this.hot() !== at;
  }

  protected hotRow(at: number): boolean {
    const active = this.active();
    return active ? active.i === at : this.hot() === at;
  }

  protected liveRow(at: number): boolean {
    const active = this.active();
    return Boolean(active && active.i === at && active.other === undefined);
  }

  protected hotSub(at: number, sub: number): boolean {
    const active = this.active();
    if (!this.liveRow(at) || !active) return false;
    return active.j === undefined ? this.hot() === sub : active.j === sub;
  }

  protected softSub(at: number, sub: number): boolean {
    const active = this.active();
    if (!this.liveRow(at) || !active) return false;
    return active.j === undefined ? this.hot() !== null && this.hot() !== sub : active.j !== sub;
  }

  protected pathPick(path: PathGeo): boolean {
    const option = this.current()?.options[path.b];
    const sub = path.s === undefined ? undefined : option?.next?.options[path.s];
    return Boolean(path.s === undefined ? option?.pick : option?.pick && sub?.pick);
  }

  protected pathHot(path: PathGeo): boolean {
    return path.s === undefined ? this.hotRow(path.b) : this.hotSub(path.b, path.s);
  }

  protected pathSoft(path: PathGeo): boolean {
    return path.s !== undefined && this.softSub(path.b, path.s);
  }

  protected pathStyle(path: PathGeo): string {
    return cssText({ "--i": path.b, "--j": path.s ?? 0 });
  }

  protected onRowEnter(at: number): void {
    if (!this.active()) this.hot.set(at);
  }

  protected onRowLeave(at: number): void {
    if (!this.active() && !this.otherOpen()) this.hot.set(null);
  }

  protected onSubEnter(at: number, sub: number, enabled: boolean): void {
    if (enabled) this.hot.set(sub);
  }

  protected onSubLeave(enabled: boolean): void {
    if (enabled) this.hot.set(null);
  }

  protected onOtherInput(event: Event): void {
    this.other.set((event.target as HTMLTextAreaElement).value);
  }

  protected onOtherKeyDown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      event.stopPropagation();
      this.closeOther();
      return;
    }
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      this.send();
    }
  }

  protected announce(message: string): void {
    this.live.set(message);
  }

  protected focusRoot(): void {
    requestAnimationFrame(() => this.root()?.nativeElement.focus({ preventScroll: true }));
  }

  private press(key: string): void {
    this.pressed.set(key);
    this.later(() => this.pressed.update((at) => (at === key ? null : at)), PRESS_MS);
  }

  private later(run: () => void, ms: number): void {
    this.timers.push(
      window.setTimeout(() => {
        run();
      }, ms) as unknown as number,
    );
  }

  private settle(decision: Decision, ms: number): void {
    const key = this.keyOf(decision);
    const leave = prefersReduced() ? 0 : LEAVE_MS;
    this.later(
      () => this.picked.update((at) => (at && at.id === key ? { ...at, leaving: true } : at)),
      ms,
    );
    this.later(() => {
      this.done.update((at) => (at[key] ? at : { ...at, [key]: true }));
      this.picked.update((at) => (at && at.id === key ? null : at));
      this.hot.set(null);
      this.tipHover.set(null);
      this.tipKey.set(null);
      this.pressed.set(null);
      this.otherOpen.set(false);
      this.other.set("");
      if (this.root()?.nativeElement.contains(document.activeElement)) this.focusRoot();
    }, ms + leave);
  }

  choose(at: number): void {
    const decision = this.current();
    if (!decision) return;
    const key = this.keyOf(decision);
    const active = this.active();
    const followUp = this.awaiting();
    if (followUp && active) {
      const option = followUp.options[at];
      if (!option) return;
      const parent = decision.options[active.i];
      if (!parent) return;
      this.press(`sopt:${active.i}:${at}`);
      this.hot.set(null);
      this.tipKey.set(null);
      this.picked.set({ ...active, j: at });
      this.announce(`${option.label} – picked. ${agentName(decision.agent)} goes ahead.`);
      void this.onChoose()?.(decision, {
        index: active.i,
        option: parent,
        followUp: { index: at, option },
      });
      this.settle(decision, RESOLVE_PICK_MS);
      return;
    }
    if (active) return;
    if (this.allowOther() && at === decision.options.length) {
      this.press("other");
      this.otherOpen.set(true);
      this.hot.set(at);
      this.focusOther = true;
      return;
    }
    const option = decision.options[at];
    if (!option) return;
    this.press(`opt:${at}`);
    this.hot.set(null);
    this.tipKey.set(null);
    this.picked.set({ id: key, i: at });
    if (option.next) {
      this.announce(`${option.label} – picked. Next: ${option.next.question}`);
      return;
    }
    this.announce(`${option.label} – picked. ${agentName(decision.agent)} goes ahead.`);
    void this.onChoose()?.(decision, { index: at, option });
    this.settle(decision, RESOLVE_PICK_MS);
  }

  send(): void {
    const text = this.other().trim();
    const decision = this.current();
    if (!decision || text.length === 0 || this.active()) return;
    const key = this.keyOf(decision);
    const agent = agentName(decision.agent);
    this.press("send");
    this.picked.set({ id: key, i: decision.options.length, other: text });
    this.announce(`Sent to the ${agent.toLowerCase()}: ${text}`);
    void (async () => {
      const result = await this.onChoose()?.(decision, { other: text });
      this.later(() => {
        const answer = result || "Got it – I'll take it from here.";
        this.picked.update((at) => (at && at.id === key ? { ...at, answer } : at));
        this.announce(`${agent}: ${answer}`);
      }, ANSWER_MS);
      this.settle(decision, RESOLVE_OTHER_MS);
    })();
  }

  next(): void {
    this.navigate(1);
  }

  previous(): void {
    this.navigate(-1);
  }

  private navigate(delta: number): void {
    const pending = this.pending();
    if (pending.length < 2 || !this.current() || this.active()) return;
    this.cursor.set((this.shown() + delta + pending.length) % pending.length);
    this.hot.set(null);
    this.tipHover.set(null);
    this.tipKey.set(null);
    this.otherOpen.set(false);
    this.other.set("");
    this.pressed.set(null);
  }

  cycleTip(): void {
    const count = this.notes().length;
    if (count === 0) return;
    this.tipKey.update((at) => (at === null ? 0 : at + 1 >= count ? null : at + 1));
  }

  hover(at: number | null): void {
    if (!this.active() || this.awaiting()) this.hot.set(at);
  }

  setOther(text: string): void {
    this.otherOpen.set(true);
    this.other.set(text);
    this.focusOther = true;
  }

  peek(at: number | null): void {
    this.tipKey.set(at);
  }

  private closeOther(): void {
    this.otherOpen.set(false);
    this.hot.set(null);
    this.focusRoot();
  }

  protected onMouseDown(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("button, a, input, textarea, mark")) return;
    this.focusRoot();
  }

  protected onKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.isComposing || !this.current()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("textarea, input")) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const act = (run: () => void) => {
      event.preventDefault();
      run();
    };
    const digit = Number(event.key);
    const followUp = this.awaiting();
    const limit = followUp
      ? followUp.options.length
      : this.current()!.options.length + (this.allowOther() ? 1 : 0);
    if (digit >= 1 && digit <= limit) return act(() => this.choose(digit - 1));
    const key = event.key.toLowerCase();
    if (key === "arrowright" || key === "j") return act(() => this.navigate(1));
    if (key === "arrowleft" || key === "k") return act(() => this.navigate(-1));
    if (key === "f") return act(() => this.cycleTip());
    if (key === "escape") {
      return act(() =>
        this.tipKey() === null ? this.otherOpen.set(false) : this.tipKey.set(null),
      );
    }
  }

  private nodeMap(): Map<string, HTMLElement> {
    const tree = this.tree()?.nativeElement;
    const out = new Map<string, HTMLElement>();
    if (!tree) return out;
    const root = tree.querySelector<HTMLElement>(".ui-dctc__root");
    if (root) out.set("root", root);
    const options = tree.querySelectorAll<HTMLElement>(".ui-dctc__opt");
    options.forEach((element, index) => out.set(`opt:${index}`, element));
    const rows = tree.querySelectorAll<HTMLElement>(".ui-dctc__row");
    rows.forEach((row, index) => {
      const leaf = row.querySelector<HTMLElement>(".ui-dctc__leaf");
      if (leaf) out.set(`leaf:${index}`, leaf);
      const subq = row.querySelector<HTMLElement>(".ui-dctc__subq");
      if (subq) out.set(`subq:${index}`, subq);
      row.querySelectorAll<HTMLElement>(".ui-dctc__sopt").forEach((element, sub) => {
        out.set(`sopt:${index}:${sub}`, element);
      });
    });
    const outElement = tree.querySelector<HTMLElement>(".ui-dctc__out");
    if (outElement) out.set("out", outElement);
    return out;
  }

  private positionTip(): void {
    const tip = this.tip()?.nativeElement;
    const body = this.body()?.nativeElement;
    const index = this.tipIndex();
    const mark =
      index === null
        ? undefined
        : this.tree()?.nativeElement.querySelectorAll<HTMLElement>(".ui-dctc__flag")[index];
    if (!tip || !body || !mark) return;
    const bodyRect = body.getBoundingClientRect();
    const scale = body.offsetWidth ? bodyRect.width / body.offsetWidth : 1;
    const rects = mark.getClientRects();
    const first = rects[0] ?? mark.getBoundingClientRect();
    const last = rects[rects.length - 1] ?? first;
    const width = tip.offsetWidth;
    const height = tip.offsetHeight;
    const top = (first.top - bodyRect.top) / scale;
    const bottom = (last.bottom - bodyRect.top) / scale;
    const center = (first.left + first.width / 2 - bodyRect.left) / scale;
    const above = bottom + 8 + height > body.offsetHeight - 4 && top - height - 8 >= 4;
    const left = Math.max(10, Math.min(center - width / 2, body.offsetWidth - width - 10));
    tip.style.top = `${above ? top - height - 8 : bottom + 8}px`;
    tip.style.left = `${left}px`;
    tip.style.setProperty("--x", `${center - left}px`);
    this.tipSide.set(above ? "above" : "below");
  }

  private sizeGrow(): void {
    if (!this.otherOpen()) return;
    const root = this.root()?.nativeElement;
    const grow = root?.querySelector<HTMLDivElement>(".ui-dctc__grow");
    const mirror = root?.querySelector<HTMLSpanElement>(".ui-dctc__mirror");
    const input = root?.querySelector<HTMLTextAreaElement>(".ui-dctc__input");
    if (!grow || !mirror || !input) return;
    const height = Math.min(Math.max(mirror.offsetHeight, 52), 72);
    if (grow.style.height.length === 0) grow.style.height = "32px";
    cancelAnimationFrame(this.growFrame);
    this.growFrame = requestAnimationFrame(() => {
      grow.style.height = `${height}px`;
    });
    const overflow = mirror.offsetHeight > 72;
    input.style.overflowY = overflow ? "auto" : "hidden";
    if (overflow) input.scrollTop = input.scrollHeight;
  }

  private measurePaths(): void {
    const tree = this.tree()?.nativeElement;
    const decision = this.current();
    if (!tree || !decision) return;
    const offset = (element: HTMLElement) => {
      let left = 0;
      let top = 0;
      let node: HTMLElement | null = element;
      while (node) {
        left += node.offsetLeft;
        top += node.offsetTop;
        const up: Element | null = node.offsetParent;
        node = up instanceof HTMLElement ? up : null;
      }
      return { left, top };
    };
    const origin = offset(tree);
    const box = (element: HTMLElement | undefined): Box | null => {
      if (!element || !element.offsetParent) return null;
      const spot = offset(element);
      return {
        l: spot.left - origin.left,
        t: spot.top - origin.top,
        r: spot.left - origin.left + element.offsetWidth,
        b: spot.top - origin.top + element.offsetHeight,
        h: element.offsetHeight,
      };
    };
    const map: PathGeo[] = [];
    const nodes = this.nodeMap();
    const root = box(nodes.get("root"));
    if (!root) return;
    const count = decision.options.length + (this.allowOther() ? 1 : 0);
    for (let i = 0; i < count; i += 1) {
      const option = box(nodes.get(`opt:${i}`));
      if (!option) continue;
      const target = i === decision.options.length ? option.t + 18 : option.t + option.h / 2;
      map.push({
        id: `b${i}`,
        b: i,
        kind: "branch",
        d: this.narrow()
          ? narrowWire(root.l + 18, root.b, option.l, option.t + Math.min(18, option.h / 2))
          : wideWire(root.r, root.t + root.h / 2, option.l, target),
      });
      const leaf = box(nodes.get(`leaf:${i}`)) ?? box(nodes.get(`subq:${i}`));
      if (leaf) {
        map.push({
          id: `l${i}`,
          b: i,
          kind: "leaf",
          d: this.narrow()
            ? narrowWire(option.l + 16, option.b, leaf.l, leaf.t + Math.min(14, leaf.h / 2))
            : wideWire(option.r, option.t + option.h / 2, leaf.l, leaf.t + leaf.h / 2),
        });
      }
      const subQuestion = box(nodes.get(`subq:${i}`));
      const subs = decision.options[i]?.next?.options ?? [];
      if (subQuestion) {
        subs.forEach((_, j) => {
          const sub = box(nodes.get(`sopt:${i}:${j}`));
          if (!sub) return;
          map.push({
            id: `s${i}-${j}`,
            b: i,
            s: j,
            kind: "sub",
            d: narrowWire(
              subQuestion.l + 14,
              subQuestion.b,
              sub.l,
              sub.t + Math.min(16, sub.h / 2),
            ),
          });
        });
      }
    }
    const out = nodes.get("out");
    const active = this.active();
    if (out && active) {
      const subBox = active.j === undefined ? null : box(nodes.get(`sopt:${active.i}:${active.j}`));
      const source =
        subBox ?? box(nodes.get(`leaf:${active.i}`)) ?? box(nodes.get(`opt:${active.i}`));
      if (source) {
        const style =
          active.other !== undefined && !this.narrow()
            ? {
                left: source.r + 24,
                maxWidth: Math.max(120, Math.min(280, tree.clientWidth - (source.r + 24))),
                top: source.t,
              }
            : {
                left: source.l + 24,
                maxWidth: Math.max(120, Math.min(280, tree.clientWidth - (source.l + 24))),
                top: source.b + 14,
              };
        this.outStyle.set(cssText(style));
        const outBox = box(out);
        if (outBox) {
          map.push({
            id: "o",
            b: active.i,
            kind: "out",
            d:
              active.other !== undefined && !this.narrow()
                ? wideWire(source.r, source.t + 18, outBox.l, outBox.t + 18)
                : narrowWire(
                    source.l + 12,
                    source.b,
                    outBox.l,
                    outBox.t + Math.min(16, outBox.h / 2),
                  ),
          });
        }
      }
    }
    const next = JSON.stringify(map);
    if (JSON.stringify(this.paths()) !== next) this.paths.set(map);
    if (this.size().w !== tree.scrollWidth || this.size().h !== tree.scrollHeight) {
      this.size.set({ w: tree.scrollWidth, h: tree.scrollHeight });
    }
  }
}
