import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
  Injector,
  afterNextRender,
} from "@angular/core";
import { Textarea as UiTextarea } from "@ui-sdk/angular/textarea";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { GateMark } from "./approval-gates-icons";
import "@danzatsu/agent-ui-core/css/approval-gates/approval-gates.css";

export type ApprovalGateKind = "tool" | "file" | "agent" | "message";
export type ApprovalGateStatus = "open" | "approved" | "edited" | "rejected";
export type ApprovalDecisionKind = "approved" | "edited" | "rejected";

export interface ApprovalDiffLine {
  type: "add" | "del" | "same";
  text: string;
}

export interface ApprovalDiffFile {
  file: string;
  lines: ApprovalDiffLine[];
}

export interface ApprovalGate {
  id: string;
  agent: string;
  avatar?: string;
  logo?: string;
  kind: ApprovalGateKind;
  action: string;
  reason: string;
  status: ApprovalGateStatus;
  at?: string;
  input?: string;
  diff?: ApprovalDiffFile[];
  files?: string[];
  context?: string[];
  holds?: string[];
  note?: string;
}

export interface ApprovalGatesProps {
  gates: ApprovalGate[];
  task?: string;
  live?: boolean;
  onDecide?: (id: string, decision: ApprovalDecisionKind, value?: string) => void;
  title?: string;
  className?: string;
}

export interface ApprovalDecisionEvent {
  id: string;
  decision: ApprovalDecisionKind;
  value?: string;
}

const KIND_WORD: Record<ApprovalGateKind, string> = {
  tool: "Tool call",
  file: "File change",
  agent: "Sub-agent",
  message: "Message",
};

const INPUT_LABEL: Record<ApprovalGateKind, string> = {
  tool: "Arguments",
  file: "Changes",
  agent: "Instructions",
  message: "Message",
};

const STATUS_WORD: Record<ApprovalGateStatus, string> = {
  open: "Waiting for you",
  approved: "Approved",
  edited: "Approved with changes",
  rejected: "Rejected",
};

const STATUS_PHRASE: Record<ApprovalGateStatus, string> = {
  open: "waiting for you",
  approved: "approved",
  edited: "edited, then approved",
  rejected: "stopped the run",
};

const PILL_WORD = {
  waiting: "Waiting on you",
  running: "Running",
  done: "Done",
  stopped: "Stopped",
} as const;

type GateState = keyof typeof PILL_WORD;

type LocalDecision = { status: ApprovalGateStatus; note?: string; order: number };

type Leaving = { gate: ApprovalGate; decision: ApprovalDecisionKind };

const plural = (value: number, singular: string) =>
  `${value.toLocaleString("en-US")} ${value === 1 ? singular : `${singular}s`}`;

const avatarSrc = (url: string) => (/^(https?:|data:|\/)/.test(url) ? url : undefined);

const HOST = ":where(:host) { display: contents; }";

@Component({
  selector: "dz-gatec-avatar",
  imports: [GateMark],
  styles: [HOST],
  template: `
    <span class="ui-gatec__avatar" [attr.data-logo]="gate().logo ? '' : null">
      @if (gate().logo) {
        <dz-gatec-brand [name]="gate().logo!" />
      } @else if (avatar()) {
        <img [src]="avatar()" alt="" width="20" height="20" />
      } @else {
        {{ gate().agent.slice(0, 1) }}
      }
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class GatecAvatar {
  readonly gate = input.required<ApprovalGate>();
  protected readonly avatar = computed(() => {
    const value = this.gate().avatar;
    return value ? avatarSrc(value) : undefined;
  });
}

@Component({
  selector: "dz-gatec-diff",
  styles: [HOST],
  template: `
    @if (gate().diff && gate().diff!.length > 0) {
      <div class="ui-gatec__section">
        <span class="ui-gatec__label">{{ label() }}</span>
        <div
          class="ui-gatec__diff"
          tabindex="0"
          [attr.aria-label]="label()"
          [attr.data-full]="full() ? '' : null"
        >
          @for (file of gate().diff!; track file.file) {
            <div class="ui-gatec__file">
              <span class="ui-gatec__file-name" dir="auto" [attr.title]="file.file">{{
                file.file
              }}</span>
              <pre>@for (line of file.lines; track $index) {<span
                class="ui-gatec__dl"
                [attr.data-type]="line.type === 'same' ? 'ctx' : line.type"
              ><span aria-hidden="true">{{ line.type === "add" ? "+" : line.type === "del" ? "−" : "" }}</span>@if (line.type !== "same") {<span class="ui-gatec__sr">{{ line.type === "add" ? "Added:" : "Removed:" }}</span>}{{ line.text }}</span>}</pre>
            </div>
          }
        </div>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class GatecDiff {
  readonly gate = input.required<ApprovalGate>();
  readonly full = input(false);
  protected readonly label = computed(() => INPUT_LABEL[this.gate().kind]);
}

@Component({
  selector: "dz-gatec-input",
  styles: [HOST],
  template: `
    @if (gate().input) {
      <div class="ui-gatec__section">
        <span class="ui-gatec__label">{{ label() }}</span>
        <pre
          class="ui-gatec__data"
          data-mono
          [attr.data-full]="full() ? '' : null"
          dir="auto"
          tabindex="0"
          [attr.aria-label]="label()"
          >{{ gate().input }}</pre>
      </div>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class GatecInput {
  readonly gate = input.required<ApprovalGate>();
  readonly full = input(false);
  protected readonly label = computed(() => INPUT_LABEL[this.gate().kind]);
}

@Component({
  selector: "dz-approval-gates",
  imports: [UiTextarea, GatecAvatar, GatecDiff, GatecInput],
  styles: [HOST],
  template: `
    <div [attr.class]="rootClass()" [attr.data-state]="state()" (keydown)="keys($event)">
      <div class="ui-gatec__summary">
        <header class="ui-gatec__bar">
          <span class="ui-gatec__mark">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <rect
                x="3.4"
                y="1.6"
                width="9.2"
                height="3"
                rx="1.2"
                fill="currentColor"
                opacity="0.3"
              ></rect>
              <rect
                x="2.2"
                y="3.6"
                width="11.6"
                height="3.4"
                rx="1.3"
                fill="currentColor"
                opacity="0.55"
              ></rect>
              <rect x="1" y="6.2" width="14" height="8.2" rx="2" fill="currentColor"></rect>
            </svg>
          </span>
          <span class="ui-gatec__title">{{ title() }}</span>
          @if (task()) {
            <span class="ui-gatec__task" dir="auto" [attr.title]="task()">{{ task() }}</span>
          }
          <span class="ui-gatec__pill" [attr.data-state]="state()">
            @if (state() === "waiting" || state() === "running") {
              <span class="ui-gatec__pulse" aria-hidden="true"></span>
            }
            {{ pillWord() }}
          </span>
        </header>
        <dl class="ui-gatec__stats">
          <div class="ui-gatec__stat">
            <dt>Waiting on you</dt>
            <dd>{{ open().length }}</dd>
          </div>
          <div class="ui-gatec__stat">
            <dt>Decided</dt>
            <dd>{{ done().length }}/{{ resolved().length }}</dd>
          </div>
          <div class="ui-gatec__stat" data-wide>
            <dt>Run</dt>
            <dd>
              <span class="ui-gatec__run" dir="auto" [attr.title]="runText()">{{ runText() }}</span>
            </dd>
          </div>
        </dl>
      </div>
      <div class="ui-gatec__body">
        <div
          #stack
          class="ui-gatec__stack"
          tabindex="-1"
          role="group"
          aria-roledescription="stack"
          [attr.aria-label]="stackLabel()"
          [attr.data-count]="Math.min(queue().length, 3)"
          [attr.style]="stackStyle()"
        >
          <div class="ui-gatec__pile">
            @for (gate of behind(); track gate.id; let layer = $index) {
              <button
                type="button"
                class="ui-gatec__back"
                tabindex="-1"
                aria-hidden="true"
                [attr.data-fresh]="fresh().includes(gate.id) ? '' : null"
                [attr.style]="cssText({ '--ui-gatec-k': layer + 1 })"
                (click)="selectedId.set(gate.id)"
              >
                <span class="ui-gatec__back-text" dir="auto">{{ gate.action }}</span>
              </button>
            }
            @if (leaving(); as leaving) {
              <div
                class="ui-gatec__card ui-gatec__card--leaving"
                [attr.data-decision]="leaving.decision"
                aria-hidden="true"
              >
                <div class="ui-gatec__card-top">
                  <dz-gatec-avatar [gate]="leaving.gate" />
                  <span class="ui-gatec__card-who" dir="auto">{{ leaving.gate.agent }}</span>
                  <span class="ui-gatec__badge" [attr.data-status]="leaving.decision">
                    {{ statusWord(leaving.decision) }}
                  </span>
                </div>
                <div class="ui-gatec__card-body">
                  <p class="ui-gatec__card-action" dir="auto">{{ leaving.gate.action }}</p>
                </div>
              </div>
            }
            @if (top(); as gate) {
              <section
                #topCard
                class="ui-gatec__card"
                [attr.aria-label]="gate.action + ' – ' + statusPhrase(gate.status)"
                [attr.data-fresh]="fresh().includes(gate.id) ? '' : null"
              >
                <div class="ui-gatec__card-top">
                  <dz-gatec-avatar [gate]="gate" />
                  <span class="ui-gatec__card-who" dir="auto">
                    <span class="ui-gatec__card-agent">{{ gate.agent }}</span>
                    {{ " · " + kindWord(gate.kind) }}
                    {{ gate.at ? " · " + gate.at : "" }}
                  </span>
                  <span class="ui-gatec__badge" [attr.data-status]="gate.status">
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M4.27 18.84C4.49 20.52 5.88 21.82 7.56 21.9C8.98 21.97 10.42 22 12 22C13.58 22 15.02 21.97 16.44 21.9C18.12 21.82 19.51 20.52 19.73 18.84C19.88 17.75 20 16.64 20 15.5C20 14.36 19.88 13.25 19.73 12.16C19.51 10.49 18.12 9.18 16.44 9.1C15.02 9.03 13.58 9 12 9C10.42 9 8.98 9.03 7.56 9.1C5.88 9.18 4.49 10.49 4.27 12.16C4.12 13.25 4 14.36 4 15.5C4 16.64 4.12 17.75 4.27 18.84Z"
                        stroke="currentColor"
                        stroke-width="2"
                      ></path>
                      <path
                        d="M7.5 9V6.5C7.5 4.01 9.51 2 12 2C14.49 2 16.5 4.01 16.5 6.5V9"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="2"
                      ></path>
                    </svg>
                    Blocking
                  </span>
                </div>
                <div class="ui-gatec__card-body">
                  <h3 class="ui-gatec__card-action" dir="auto">{{ gate.action }}</h3>
                  <p class="ui-gatec__card-why" dir="auto">{{ gate.reason }}</p>
                  @if (editing()) {
                    <div class="ui-gatec__section">
                      <span class="ui-gatec__label">{{ editSectionLabel(gate) }}</span>
                      <textarea
                        #editField
                        uiTextarea
                        class="ui-gatec__edit"
                        [attr.data-mono]="gate.kind === 'tool' ? '' : null"
                        [attr.aria-label]="editLabel(gate)"
                        [attr.placeholder]="
                          gate.kind === 'file'
                            ? 'e.g. Keep the old price for existing customers'
                            : null
                        "
                        [attr.spellcheck]="gate.kind !== 'tool'"
                        [value]="draft()"
                        [attr.rows]="editRows(gate)"
                        (valueChange)="draft.set($event)"
                        (keydown)="editKey($event, gate)"
                      ></textarea>
                    </div>
                  } @else if (gate.diff && gate.diff.length > 0) {
                    <dz-gatec-diff [gate]="gate" [full]="isExpanded(gate.id)" />
                  } @else {
                    <dz-gatec-input [gate]="gate" [full]="isExpanded(gate.id)" />
                  }
                  @if (gate.context?.length || gate.files?.length) {
                    <div class="ui-gatec__extra">
                      <button
                        type="button"
                        class="ui-gatec__more"
                        [attr.aria-expanded]="isExpanded(gate.id)"
                        [attr.aria-controls]="rid + '-' + gate.id + '-more'"
                        (click)="toggleExpanded(gate.id)"
                      >
                        {{ isExpanded(gate.id) ? "Less context" : "Full context" }}
                        <span
                          class="ui-gatec__more-chev"
                          [attr.data-open]="isExpanded(gate.id) ? '' : null"
                        >
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            aria-hidden="true"
                          >
                            <path
                              d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                              stroke="currentColor"
                              stroke-linecap="round"
                              stroke-linejoin="round"
                              stroke-width="1.8"
                              [attr.data-open]="isExpanded(gate.id) ? '' : null"
                            ></path>
                          </svg>
                        </span>
                      </button>
                      <div
                        class="ui-gatec__fold"
                        [id]="rid + '-' + gate.id + '-more'"
                        [attr.data-open]="isExpanded(gate.id) ? '' : null"
                        [attr.inert]="!isExpanded(gate.id) ? '' : null"
                      >
                        <div class="ui-gatec__fold-in">
                          @if (gate.context && gate.context.length > 0) {
                            <div class="ui-gatec__section">
                              <span class="ui-gatec__label">Before this</span>
                              <ol
                                class="ui-gatec__context"
                                tabindex="0"
                                aria-label="Steps before this"
                              >
                                @for (step of gate.context; track $index) {
                                  <li dir="auto">{{ step }}</li>
                                }
                              </ol>
                            </div>
                          }
                          @if (gate.files && gate.files.length > 0) {
                            <div class="ui-gatec__section">
                              <span class="ui-gatec__label">Touches</span>
                              <ul class="ui-gatec__files">
                                @for (file of gate.files; track $index) {
                                  <li dir="auto" [attr.title]="file">{{ file }}</li>
                                }
                              </ul>
                            </div>
                          }
                        </div>
                      </div>
                    </div>
                  }
                </div>
                <div class="ui-gatec__actions">
                  @if (editing()) {
                    <button type="button" class="ui-gatec__btn" data-quiet (click)="cancelEdit()">
                      Cancel
                    </button>
                    <button
                      type="button"
                      class="ui-gatec__btn"
                      data-primary
                      [disabled]="draft().trim().length === 0"
                      (click)="decide(gate, 'edited', draft())"
                    >
                      Approve with changes
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="ui-gatec__btn"
                      data-quiet
                      data-edit
                      (click)="startEdit(gate)"
                    >
                      <svg
                        width="14"
                        height="14"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M14.07 3.89C14.82 3.08 15.19 2.67 15.59 2.44C16.54 1.87 17.72 1.85 18.69 2.39C19.09 2.62 19.48 3.01 20.25 3.79C21.01 4.58 21.4 4.97 21.62 5.38C22.14 6.37 22.13 7.57 21.57 8.55C21.34 8.96 20.94 9.34 20.15 10.1L10.75 19.15C9.25 20.6 8.5 21.32 7.57 21.68C6.63 22.05 5.6 22.02 3.55 21.97L3.27 21.96C2.64 21.94 2.33 21.94 2.14 21.73C1.96 21.52 1.99 21.2 2.04 20.57L2.06 20.22C2.2 18.42 2.27 17.53 2.62 16.72C2.97 15.91 3.58 15.26 4.79 13.94L14.07 3.89Z"
                          stroke="currentColor"
                          stroke-width="1.8"
                          stroke-linejoin="round"
                        ></path>
                        <path
                          d="M13 4L20 11"
                          stroke="currentColor"
                          stroke-width="1.8"
                          stroke-linejoin="round"
                        ></path>
                      </svg>
                      {{ gate.kind === "file" ? "Ask for changes" : "Edit" }}
                    </button>
                    <span class="ui-gatec__spacer"></span>
                    <button type="button" class="ui-gatec__btn" (click)="decide(gate, 'rejected')">
                      Reject
                    </button>
                    <button
                      type="button"
                      class="ui-gatec__btn"
                      data-primary
                      data-approve
                      (click)="decide(gate, 'approved')"
                    >
                      Approve
                    </button>
                  }
                </div>
              </section>
            } @else {
              <section class="ui-gatec__card ui-gatec__card--empty">
                <span class="ui-gatec__empty-mark" [attr.data-state]="state()" aria-hidden="true">
                  @if (stoppedBy()) {
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M7 7L17 17M17 7L7 17"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="3"
                      ></path>
                    </svg>
                  } @else {
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M5 14.5C5 14.5 6.5 14.5 8.5 18C8.5 18 14.06 8.83 19 7"
                        stroke="currentColor"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        stroke-width="3"
                      ></path>
                    </svg>
                  }
                </span>
                <p class="ui-gatec__empty-title">{{ emptyTitle() }}</p>
                <p class="ui-gatec__empty-sub">{{ emptySub() }}</p>
              </section>
            }
          </div>
        </div>
        @if (top(); as gate) {
          <div class="ui-gatec__after">
            <div
              class="ui-gatec__pager"
              [attr.data-off]="open().length < 2 ? '' : null"
              [attr.inert]="open().length < 2 ? '' : null"
            >
              <button
                type="button"
                class="ui-gatec__page"
                aria-label="Previous request"
                (click)="move(-1)"
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  style="transform: rotate(90deg)"
                >
                  <path
                    d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.8"
                  ></path>
                </svg>
              </button>
              <span class="ui-gatec__page-n" aria-hidden="true"
                >{{ index() + 1 }} of {{ open().length }}</span
              >
              <button
                type="button"
                class="ui-gatec__page"
                aria-label="Next request"
                (click)="move(1)"
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  style="transform: rotate(-90deg)"
                >
                  <path
                    d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.8"
                  ></path>
                </svg>
              </button>
            </div>
            @if (gate.holds && gate.holds.length > 0) {
              <p class="ui-gatec__holds" [attr.title]="gate.holds!.join(', ')">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M4.27 18.84C4.49 20.52 5.88 21.82 7.56 21.9C8.98 21.97 10.42 22 12 22C13.58 22 15.02 21.97 16.44 21.9C18.12 21.82 19.51 20.52 19.73 18.84C19.88 17.75 20 16.64 20 15.5C20 14.36 19.88 13.25 19.73 12.16C19.51 10.49 18.12 9.18 16.44 9.1C15.02 9.03 13.58 9 12 9C10.42 9 8.98 9.03 7.56 9.1C5.88 9.18 4.49 10.49 4.27 12.16C4.12 13.25 4 14.36 4 15.5C4 16.64 4.12 17.75 4.27 18.84Z"
                    stroke="currentColor"
                    stroke-width="2"
                  ></path>
                  <path
                    d="M7.5 9V6.5C7.5 4.01 9.51 2 12 2C14.49 2 16.5 4.01 16.5 6.5V9"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                  ></path>
                </svg>
                <span>
                  {{
                    "Holds " +
                      gate.holds!.length +
                      " " +
                      (gate.holds!.length === 1 ? "step" : "steps") +
                      ": "
                  }}
                  <span class="ui-gatec__held">{{ gate.holds!.join(", ") }}</span>
                </span>
              </p>
            }
          </div>
        }
        @if (done().length > 0) {
          <div class="ui-gatec__done">
            <span class="ui-gatec__label">Decided</span>
            <ol class="ui-gatec__rows">
              @for (gate of done(); track gate.id) {
                <li
                  class="ui-gatec__row"
                  [attr.data-status]="gate.status"
                  [attr.data-open]="isExpanded(gate.id) ? '' : null"
                  [attr.data-fresh]="fresh().includes(gate.id) ? '' : null"
                >
                  <button
                    type="button"
                    class="ui-gatec__row-head"
                    [attr.aria-expanded]="isExpanded(gate.id)"
                    [attr.aria-controls]="rid + '-' + gate.id + '-row'"
                    (click)="toggleExpanded(gate.id)"
                  >
                    <span
                      class="ui-gatec__row-mark"
                      [attr.data-status]="gate.status"
                      aria-hidden="true"
                    >
                      @if (gate.status === "rejected") {
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M7 7L17 17M17 7L7 17"
                            stroke="currentColor"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="3"
                          ></path>
                        </svg>
                      } @else {
                        <svg
                          width="10"
                          height="10"
                          viewBox="0 0 24 24"
                          fill="none"
                          aria-hidden="true"
                        >
                          <path
                            d="M5 14.5C5 14.5 6.5 14.5 8.5 18C8.5 18 14.06 8.83 19 7"
                            stroke="currentColor"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="3"
                          ></path>
                        </svg>
                      }
                    </span>
                    <span class="ui-gatec__row-action" dir="auto" [attr.title]="gate.action">{{
                      gate.action
                    }}</span>
                    <span class="ui-gatec__row-who" dir="auto">{{ gate.agent }}</span>
                    <span class="ui-gatec__row-outcome" [attr.data-status]="gate.status">
                      @if (gate.status === "rejected") {
                        <span class="ui-gatec__row-tag">Stopped the run</span>
                      } @else {
                        {{ statusWord(gate.status) }}
                      }
                      @if (gate.at) {
                        <span class="ui-gatec__row-at">{{ " · " + gate.at }}</span>
                      }
                    </span>
                    <span
                      class="ui-gatec__row-chev"
                      [attr.data-open]="isExpanded(gate.id) ? '' : null"
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        aria-hidden="true"
                      >
                        <path
                          d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                          stroke="currentColor"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="1.8"
                          [attr.data-open]="isExpanded(gate.id) ? '' : null"
                        ></path>
                      </svg>
                    </span>
                  </button>
                  <div
                    class="ui-gatec__fold"
                    [id]="rid + '-' + gate.id + '-row'"
                    [attr.data-open]="isExpanded(gate.id) ? '' : null"
                    [attr.inert]="!isExpanded(gate.id) ? '' : null"
                  >
                    <div class="ui-gatec__fold-in ui-gatec__row-body">
                      <p class="ui-gatec__card-why" dir="auto">{{ gate.reason }}</p>
                      @if (gate.note) {
                        <p class="ui-gatec__note" [attr.data-status]="gate.status" dir="auto">
                          {{ gate.note }}
                        </p>
                      }
                      @if (gate.input) {
                        <div class="ui-gatec__section">
                          <span class="ui-gatec__label">{{ inputLabel(gate.kind) }}</span>
                          <pre
                            class="ui-gatec__data"
                            data-mono
                            dir="auto"
                            tabindex="0"
                            [attr.aria-label]="inputLabel(gate.kind)"
                            >{{ gate.input }}</pre>
                        </div>
                      } @else if (gate.diff && gate.diff.length > 0) {
                        <dz-gatec-diff [gate]="gate" />
                      }
                    </div>
                  </div>
                </li>
              }
            </ol>
          </div>
        }
      </div>
      <span class="ui-gatec__sr" role="status" aria-live="polite">{{ message() }}</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApprovalGates {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly uid = nextGatesId++;
  private readonly topCard = viewChild<ElementRef<HTMLElement>>("topCard");
  private readonly editField = viewChild<ElementRef<HTMLTextAreaElement>>("editField");

  readonly gates = input.required<ApprovalGate[]>();
  readonly task = input<string>();
  readonly live = input(false);
  readonly onDecide = output<ApprovalDecisionEvent>();
  readonly title = input("Approvals");
  readonly className = input("");

  protected readonly rid = `dz-gatec-${this.uid}`;
  protected readonly decided = signal<Record<string, LocalDecision>>({});
  protected readonly selectedId = signal<string | null>(null);
  protected readonly editing = signal(false);
  protected readonly draft = signal("");
  protected readonly expanded = signal<Record<string, boolean>>({});
  protected readonly leaving = signal<Leaving | null>(null);
  protected readonly fresh = signal<string[]>([]);
  protected readonly message = signal("");
  private readonly frontH = signal(0);
  private readonly floor = signal(0);

  private readonly heights = new Map<string, number>();
  private known: Set<string> | null = null;
  private previousTop: ApprovalGate | undefined;

  protected readonly rootClass = computed(() => cn("ui-gatec", this.className()));

  protected readonly resolved = computed(() =>
    this.gates().map((gate) => {
      const local = this.decided()[gate.id];
      if (!local || gate.status !== "open") return gate;
      return {
        ...gate,
        status: local.status,
        note: local.note ?? gate.note,
        at: "just now",
      };
    }),
  );

  protected readonly open = computed(() =>
    this.resolved().filter((gate) => gate.status === "open"),
  );

  protected readonly done = computed(() => {
    const local = this.decided();
    return this.resolved()
      .filter((gate) => gate.status !== "open")
      .map((gate, at) => ({ gate, rank: local[gate.id] ? 10_000 + local[gate.id]!.order : at }))
      .sort((a, b) => b.rank - a.rank)
      .map((entry) => entry.gate);
  });

  protected readonly stoppedBy = computed(() =>
    this.done().find((gate) => gate.status === "rejected"),
  );

  protected readonly state = computed<GateState>(() => {
    if (this.stoppedBy()) return "stopped";
    if (this.open().length > 0) return "waiting";
    return this.live() ? "running" : "done";
  });

  protected readonly top = computed(() => {
    const open = this.open();
    const selected = this.selectedId();
    return open.find((gate) => gate.id === selected) ?? open[0];
  });

  protected readonly index = computed(() => {
    const gate = this.top();
    return gate ? this.open().indexOf(gate) : -1;
  });

  protected readonly queue = computed(() => {
    const gate = this.top();
    if (!gate) return [];
    const open = this.open();
    const index = this.index();
    return [...open.slice(index), ...open.slice(0, index)];
  });

  protected readonly behind = computed(() => this.queue().slice(1, 3));

  protected readonly holds = computed(() =>
    this.open().reduce((total, gate) => total + (gate.holds?.length ?? 0), 0),
  );

  protected readonly pillWord = computed(() => PILL_WORD[this.state()]);

  protected readonly stackLabel = computed(() => {
    const gate = this.top();
    return gate
      ? `${plural(this.open().length, "request")} waiting – ${this.index() + 1} of ${this.open().length}`
      : "Nothing waits";
  });

  protected readonly runText = computed(() => {
    const stoppedBy = this.stoppedBy();
    if (stoppedBy) return `Stopped at “${stoppedBy.action}”`;
    const open = this.open();
    if (open.length > 0) {
      const holds = this.holds();
      const steps =
        holds > 0 ? `${plural(holds, "step")} ${holds === 1 ? "waits" : "wait"}` : "the run waits";
      return `Paused – ${steps} on ${plural(open.length, "gate")}`;
    }
    if (this.live()) return "Running – nothing waits";
    return this.resolved().length > 0 ? "Every gate is through" : "No approvals in this run";
  });

  protected readonly stackStyle = computed(() =>
    cssText({
      "--ui-gatec-front-h": `${Math.round(this.frontH())}px`,
      "--ui-gatec-floor": `${Math.round(this.floor())}px`,
    }),
  );

  protected readonly emptyTitle = computed(() => {
    if (this.stoppedBy()) return "The run stopped";
    if (this.live()) return "Nothing waits for you";
    return this.resolved().length > 0 ? "Every gate is through" : "No approvals in this run";
  });

  protected readonly emptySub = computed(() => {
    const stoppedBy = this.stoppedBy();
    if (stoppedBy) return `“${stoppedBy.action}” was rejected – nothing after it runs`;
    if (this.live()) return "New requests show up here as the agents ask";
    return "The run needed you for nothing else";
  });

  constructor() {
    effect((onCleanup) => {
      const top = this.top();
      const element = this.topCard()?.nativeElement;
      if (!top || !element) {
        if (!top) this.heights.clear();
        return;
      }
      const measure = () => {
        if (!this.top()) return;
        const height = element.offsetHeight;
        this.heights.set(top.id, height);
        const tallest = Math.max(...this.heights.values());
        this.frontH.set(height);
        this.floor.set(tallest);
      };
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      onCleanup(() => observer.disconnect());
    });

    effect((onCleanup) => {
      const ids = this.resolved().map((gate) => gate.id);
      if (this.known === null) {
        this.known = new Set(ids);
        return;
      }
      const added = this.open()
        .filter((gate) => !this.known!.has(gate.id))
        .map((gate) => gate.id);
      this.known = new Set(ids);
      if (added.length === 0) return;
      this.fresh.set(added);
      const timer = window.setTimeout(() => this.fresh.set([]), 620);
      onCleanup(() => window.clearTimeout(timer));
    });

    effect(() => {
      if (!this.editing()) return;
      const element =
        this.editField()?.nativeElement ??
        this.host.nativeElement.querySelector<HTMLTextAreaElement>(".ui-gatec__edit");
      element?.focus();
    });

    effect(() => {
      const previous = this.previousTop;
      const top = this.top();
      this.previousTop = top;
      if (!previous || previous.id === top?.id || this.decided()[previous.id]) return;
      const current = this.resolved().find((gate) => gate.id === previous.id);
      if (current && current.status !== "open") {
        this.leaving.set({ gate: previous, decision: current.status });
      }
    });

    effect((onCleanup) => {
      if (!this.leaving()) return;
      const timer = window.setTimeout(() => this.leaving.set(null), 360);
      onCleanup(() => window.clearTimeout(timer));
    });
  }

  private focusAfterRender(kind: "approve" | "edit"): void {
    afterNextRender(
      () => {
        const selector =
          kind === "approve" ? ".ui-gatec__btn[data-approve]" : ".ui-gatec__btn[data-edit]";
        this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus();
      },
      { injector: this.injector },
    );
  }

  protected cssText = cssText;
  protected readonly Math = Math;

  protected kindWord(kind: ApprovalGateKind): string {
    return KIND_WORD[kind];
  }

  protected inputLabel(kind: ApprovalGateKind): string {
    return INPUT_LABEL[kind];
  }

  protected statusWord(status: ApprovalGateStatus): string {
    return STATUS_WORD[status];
  }

  protected statusPhrase(status: ApprovalGateStatus): string {
    return STATUS_PHRASE[status];
  }

  protected isExpanded(id: string): boolean {
    return this.expanded()[id] ?? false;
  }

  protected toggleExpanded(id: string): void {
    this.expanded.update((previous: Record<string, boolean>) => ({
      ...previous,
      [id]: !(previous[id] ?? false),
    }));
  }

  protected editSectionLabel(gate: ApprovalGate): string {
    return gate.kind === "file" ? "What should change?" : INPUT_LABEL[gate.kind];
  }

  protected editLabel(gate: ApprovalGate): string {
    return gate.kind === "file"
      ? "What should change"
      : `Edit ${INPUT_LABEL[gate.kind].toLowerCase()}`;
  }

  protected editRows(gate: ApprovalGate): number {
    return gate.kind === "file" ? 3 : Math.min(9, Math.max(3, this.draft().split("\n").length + 1));
  }

  protected startEdit(gate: ApprovalGate): void {
    this.draft.set(gate.kind === "file" ? "" : (gate.input ?? ""));
    this.editing.set(true);
  }

  protected cancelEdit(): void {
    this.editing.set(false);
    this.focusAfterRender("edit");
  }

  protected editKey(event: KeyboardEvent, gate: ApprovalGate): void {
    if (event.key === "Escape") {
      event.stopPropagation();
      this.editing.set(false);
      this.focusAfterRender("edit");
      return;
    }
    if (
      event.key === "Enter" &&
      (event.metaKey || event.ctrlKey) &&
      this.draft().trim().length > 0
    ) {
      event.preventDefault();
      this.decide(gate, "edited", this.draft());
    }
  }

  protected decide(gate: ApprovalGate, decision: ApprovalDecisionKind, value?: string): void {
    const note =
      decision === "edited" && value !== undefined
        ? gate.kind === "file"
          ? `Asked for: ${value}`
          : `Changed to: ${value}`
        : undefined;
    const left = this.open().length - 1;
    this.decided.update((previous: Record<string, LocalDecision>) => ({
      ...previous,
      [gate.id]: {
        status: decision,
        note,
        order: Object.keys(previous).length,
      },
    }));
    this.leaving.set({ gate, decision });
    this.editing.set(false);
    this.selectedId.set(null);
    this.onDecide.emit({ id: gate.id, decision, value });
    this.message.set(
      `${STATUS_WORD[decision]}: ${gate.action}. ${
        left > 0 ? `${plural(left, "request")} left` : "Nothing waits any more"
      }`,
    );
    this.focusAfterRender("approve");
  }

  protected move(step: number): void {
    const open = this.open();
    if (open.length < 2) return;
    const at = this.top() ? open.indexOf(this.top()!) : 0;
    const next = open[(at + step + open.length) % open.length];
    if (!next) return;
    const stack = this.host.nativeElement.querySelector(".ui-gatec__stack");
    const hadFocus = stack?.contains(document.activeElement) ?? false;
    this.selectedId.set(next.id);
    this.editing.set(false);
    if (hadFocus) this.focusAfterRender("approve");
  }

  protected keys(event: KeyboardEvent): void {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("textarea")) return;
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if (this.open().length < 2) return;
    event.preventDefault();
    this.move(event.key === "ArrowRight" ? 1 : -1);
  }
}

let nextGatesId = 0;
