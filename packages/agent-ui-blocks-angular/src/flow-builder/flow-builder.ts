import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  untracked,
  viewChild,
  afterRenderEffect,
} from "@angular/core";
import type { OutputEmitterRef } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/flow-builder/flow-builder.css";

export type FlowKind = "trigger" | "action" | "agent" | "branch" | "wait";
export type FlowStatus = "idle" | "running" | "done" | "failed" | "skipped";

export interface FlowPath {
  id: string;
  title: string;
  steps: FlowStep[];
}

export interface FlowStep {
  id: string;
  kind: FlowKind;
  title: string;
  detail?: string;
  note?: string;
  icon?: string;
  paths?: FlowPath[];
}

export interface FlowTemplate {
  kind: FlowKind;
  title: string;
  detail?: string;
  icon?: string;
  paths?: string[];
}

export interface FlowBuilderProps {
  name?: string;
  steps?: FlowStep[];
  defaultSteps?: FlowStep[];
  onStepsChange?: (steps: FlowStep[]) => void;
  templates?: FlowTemplate[];
  triggers?: FlowTemplate[];
  status?: Record<string, FlowStatus>;
  selected?: string | null;
  defaultSelected?: string | null;
  onSelect?: (id: string | null) => void;
  onRun?: () => void;
  onStop?: () => void;
  height?: number;
  className?: string;
}

const KIND_WORD: Record<FlowKind, string> = {
  trigger: "Trigger",
  action: "Action",
  agent: "Agent",
  branch: "If / else",
  wait: "Wait",
};

const STATUS_WORD: Record<FlowStatus, string> = {
  idle: "",
  running: "Running",
  done: "Passed",
  failed: "Failed",
  skipped: "Skipped",
};

/** Tenths under ten seconds, whole seconds under a minute, then m:ss. */
function msLabel(ms: number): string {
  const seconds = Math.max(0, ms) / 1000;
  if (seconds < 10) return `${seconds.toFixed(1)}s`;
  if (seconds < 60) return `${Math.round(seconds)}s`;
  return `${Math.floor(seconds / 60)}m ${String(Math.round(seconds % 60)).padStart(2, "0")}s`;
}

function stepCount(count: number): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? "step" : "steps"}`;
}

/** What a step does when it carries no note of its own. */
function actText(step: FlowStep, isTrigger: boolean): string {
  if (isTrigger) return "Starts the flow";
  if (step.kind === "branch") {
    const paths = step.paths ?? [];
    if (paths.length === 0) return "Splits the flow";
    return `Goes on as ${paths.map((path, at) => path.title || `Path ${at + 1}`).join(" or ")}`;
  }
  if (step.kind === "wait") return "Holds, then carries on";
  if (step.kind === "agent") return "Reads, decides, writes";
  return "Runs one action";
}

const DEFAULT_ICON: Record<FlowKind, string> = {
  trigger: "webhook",
  action: "task",
  agent: "task",
  branch: "branch",
  wait: "wait",
};

/** The agent mark: 3 × 3 pixels, the lit cells in fixed positions. */
const ON_CELLS = new Set([0, 1, 2, 4, 6, 8]);
const CELLS = Array.from({ length: 9 }, (_, cell) => cell);

const NO_STEPS: FlowStep[] = [];
const NO_TEMPLATES: FlowTemplate[] = [];
const NO_STATUS: Record<string, FlowStatus> = {};
const NO_HISTORY: FlowStep[][] = [];

let serial = 0;
let uidSerial = 0;

function nextId(prefix: string): string {
  serial += 1;
  return `${prefix}-${String(serial)}`;
}

function pathTemplate(template: FlowTemplate): FlowPath[] {
  return (template.paths ?? []).map((title) => ({ id: nextId("path"), title, steps: [] }));
}

/** Step ids in reading order, paths included. */
function orderOf(steps: FlowStep[], out: string[] = []): string[] {
  for (const step of steps) {
    out.push(step.id);
    for (const path of step.paths ?? []) orderOf(path.steps, out);
  }
  return out;
}

function indexOf(steps: FlowStep[]): Map<string, number> {
  const map = new Map<string, number>();
  const walk = (list: FlowStep[]): void => {
    for (const step of list) {
      map.set(step.id, map.size);
      for (const path of step.paths ?? []) walk(path.steps);
    }
  };
  walk(steps);
  return map;
}

function findStep(steps: FlowStep[], id: string): FlowStep | null {
  for (const step of steps) {
    if (step.id === id) return step;
    for (const path of step.paths ?? []) {
      const found = findStep(path.steps, id);
      if (found) return found;
    }
  }
  return null;
}

function slotOf(
  steps: FlowStep[],
  id: string,
  pathId: string | null = null,
): { pathId: string | null; index: number } | null {
  const index = steps.findIndex((step) => step.id === id);
  if (index >= 0) return { pathId, index };
  for (const step of steps) {
    for (const path of step.paths ?? []) {
      const found = slotOf(path.steps, id, path.id);
      if (found) return found;
    }
  }
  return null;
}

function withList(
  steps: FlowStep[],
  pathId: string | null,
  change: (list: FlowStep[]) => FlowStep[],
): FlowStep[] {
  if (pathId === null) return change(steps);
  return steps.map((step) =>
    step.paths?.some((path) => path.id === pathId)
      ? {
          ...step,
          paths: step.paths.map((path) =>
            path.id === pathId ? { ...path, steps: change(path.steps) } : path,
          ),
        }
      : step,
  );
}

function insertStep(
  steps: FlowStep[],
  pathId: string | null,
  afterId: string | null,
  step: FlowStep,
): FlowStep[] {
  return withList(steps, pathId, (list) => {
    const at = afterId === null ? 0 : list.findIndex((entry) => entry.id === afterId) + 1;
    return [...list.slice(0, at), step, ...list.slice(at)];
  });
}

function removeStep(steps: FlowStep[], id: string): FlowStep[] {
  const slot = slotOf(steps, id);
  if (!slot) return steps;
  return withList(steps, slot.pathId, (list) => {
    const index = list.findIndex((entry) => entry.id === id);
    if (index < 0) return list;
    const target = list[index];
    if (!target) return list;
    // An If / else hands its first path's steps back up.
    const handed = target.kind === "branch" ? (target.paths?.[0]?.steps ?? []) : [];
    return [...list.slice(0, index), ...handed, ...list.slice(index + 1)];
  });
}

function moveStep(steps: FlowStep[], id: string, delta: number): FlowStep[] {
  const slot = slotOf(steps, id);
  if (!slot) return steps;
  return withList(steps, slot.pathId, (list) => {
    const index = list.findIndex((entry) => entry.id === id);
    const next = index + delta;
    if (index < 0 || next < 0 || next >= list.length) return list;
    const copy = [...list];
    const [entry] = copy.splice(index, 1);
    if (!entry) return copy;
    copy.splice(next, 0, entry);
    return copy;
  });
}

interface Stamp {
  start: number;
  end?: number;
}

interface MenuState {
  pathId: string | null;
  afterId: string | null;
  triggers: boolean;
  label: string;
  left: number;
  top: number;
  up: boolean;
}

interface LinkContext {
  pathId: string | null;
  afterId: string | null;
  at: number;
  end: boolean;
  dot: boolean;
  flow: FlowStatus | undefined;
  label: string;
  expanded: boolean;
}

const HOST = ":where(:host) { display: contents; }";

/** An icon lookup, matching the React glyph set. */
@Component({
  selector: "dz-flow-glyph",
  styles: [HOST],
  template: `
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      @switch (name()) {
        @case ("schedule") {
          <path d="M16.5 2V5M7.5 2V5M12 2V5"></path>
          <path
            d="M13 3.5H11C7.70017 3.5 6.05025 3.5 5.02513 4.52513C4 5.55025 4 7.20017 4 10.5V15C4 18.2998 4 19.9497 5.02513 20.9749C6.05025 22 7.70017 22 11 22H13C16.2998 22 17.9497 22 18.9749 20.9749C20 19.9497 20 18.2998 20 15V10.5C20 7.20017 20 5.55025 18.9749 4.52512C17.9497 3.5 16.2998 3.5 13 3.5Z"
          ></path>
          <path d="M8 15H12M8 11H16"></path>
        }
        @case ("slack") {
          <path
            d="M13 9.25V3.75C13 2.7835 13.7835 2 14.75 2C15.7165 2 16.5 2.7835 16.5 3.75V9.25C16.5 10.2165 15.7165 11 14.75 11C13.7835 11 13 10.2165 13 9.25Z"
          ></path>
          <path
            d="M7.5 20.25V14.75C7.5 13.7835 8.2835 13 9.25 13C10.2165 13 11 13.7835 11 14.75V20.25C11 21.2165 10.2165 22 9.25 22C8.2835 22 7.5 21.2165 7.5 20.25Z"
          ></path>
          <path
            d="M14.75 13L20.25 13C21.2165 13 22 13.7835 22 14.75C22 15.7165 21.2165 16.5 20.25 16.5L14.75 16.5C13.7835 16.5 13 15.7165 13 14.75C13 13.7835 13.7835 13 14.75 13Z"
          ></path>
          <path
            d="M3.75 7.5L9.25 7.5C10.2165 7.5 11 8.2835 11 9.25C11 10.2165 10.2165 11 9.25 11L3.75 11C2.7835 11 2 10.2165 2 9.25C2 8.2835 2.7835 7.5 3.75 7.5Z"
          ></path>
          <path
            d="M7 3.75C7 4.7165 7.7835 5.5 8.75 5.5H10.5V3.75C10.5 2.7835 9.7165 2 8.75 2C7.7835 2 7 2.7835 7 3.75Z"
          ></path>
          <path
            d="M17 20.25C17 19.2835 16.2165 18.5 15.25 18.5H13.5V20.25C13.5 21.2165 14.2835 22 15.25 22C16.2165 22 17 21.2165 17 20.25Z"
          ></path>
          <path
            d="M20.25 7C19.2835 7 18.5 7.7835 18.5 8.75L18.5 10.5H20.25C21.2165 10.5 22 9.7165 22 8.75C22 7.7835 21.2165 7 20.25 7Z"
          ></path>
          <path
            d="M3.75 17C4.7165 17 5.5 16.2165 5.5 15.25V13.5L3.75 13.5C2.7835 13.5 2 14.2835 2 15.25C2 16.2165 2.7835 17 3.75 17Z"
          ></path>
        }
        @case ("database") {
          <ellipse cx="12" cy="5" rx="8" ry="3"></ellipse>
          <path d="M7 10.842C7.60158 11.0229 8.27434 11.1718 9 11.282"></path>
          <path d="M20 12C20 13.6569 16.4183 15 12 15C7.58172 15 4 13.6569 4 12"></path>
          <path d="M7 17.842C7.60158 18.0229 8.27434 18.1718 9 18.282"></path>
          <path d="M20 5V19C20 20.6569 16.4183 22 12 22C7.58172 22 4 20.6569 4 19V5"></path>
        }
        @case ("mail") {
          <path d="M2 6L8.91302 9.91697C11.4616 11.361 12.5384 11.361 15.087 9.91697L22 6"></path>
          <path
            d="M2.01577 13.4756C2.08114 16.5412 2.11383 18.0739 3.24496 19.2094C4.37608 20.3448 5.95033 20.3843 9.09883 20.4634C11.0393 20.5122 12.9607 20.5122 14.9012 20.4634C18.0497 20.3843 19.6239 20.3448 20.7551 19.2094C21.8862 18.0739 21.9189 16.5412 21.9842 13.4756C22.0053 12.4899 22.0053 11.5101 21.9842 10.5244C21.9189 7.45886 21.8862 5.92609 20.7551 4.79066C19.6239 3.65523 18.0497 3.61568 14.9012 3.53657C12.9607 3.48781 11.0393 3.48781 9.09882 3.53656C5.95033 3.61566 4.37608 3.65521 3.24495 4.79065C2.11382 5.92608 2.08114 7.45885 2.01576 10.5244C1.99474 11.5101 1.99475 12.4899 2.01577 13.4756Z"
          ></path>
        }
        @case ("wait") {
          <circle cx="12" cy="12" r="10"></circle>
          <path d="M12 8V12L14 14"></path>
        }
        @case ("branch") {
          <path
            d="M7 19H13C15.8284 19 17.2426 19 18.1213 18.1213C19 17.2426 19 15.8284 19 13V10M19 10C19.7002 10 21.0085 11.9943 21.5 12.5M19 10C18.2998 10 16.9915 11.9943 16.5 12.5"
          ></path>
          <path d="M5 7L5 17"></path>
          <circle cx="5" cy="5" r="2"></circle>
          <circle cx="19" cy="5" r="2"></circle>
          <circle cx="5" cy="19" r="2"></circle>
        }
        @case ("webhook") {
          <path d="M6 9a6 6 0 0 1 12 0"></path>
          <path d="M9 12.5a3 3 0 0 1 6 0"></path>
          <path d="M12 15.5V17"></path>
          <circle cx="12" cy="19" r="2"></circle>
        }
        @case ("form") {
          <rect x="4" y="3" width="16" height="18" rx="2.5"></rect>
          <path d="M8 8H16M8 12H16M8 16H12"></path>
        }
        @case ("message") {
          <path
            d="M21 11.5C21 16.1944 16.9706 20 12 20C10.6641 20 9.40026 19.7264 8.26885 19.2413L3 21L4.65471 16.2783C3.61112 14.9476 3 13.2972 3 11.5C3 6.80558 7.02944 3 12 3C16.9706 3 21 6.80558 21 11.5Z"
          ></path>
        }
        @case ("http") {
          <path d="M4 8H17M13 4L17 8L13 12"></path>
          <path d="M20 16H7M11 12L7 16L11 20"></path>
        }
        @case ("user") {
          <circle cx="12" cy="8" r="4"></circle>
          <path d="M4 21C4 16.5817 7.58172 13 12 13C16.4183 13 20 16.5817 20 21"></path>
        }
        @case ("task") {
          <path d="M4 12.5L9 17.5L20 6.5"></path>
        }
        @case ("flash") {
          <path d="M13 2L4 14H10L9 22L20 10H14L13 2Z"></path>
        }
        @default {
          <circle cx="12" cy="12" r="8"></circle>
        }
      }
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FlowGlyph {
  readonly name = input.required<string>();
}

/** The plus mark used on links and the empty start. */
@Component({
  selector: "dz-flow-plus",
  styles: [HOST],
  template: `
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M12 4V20M20 12H4"></path>
    </svg>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class FlowPlus {}

@Component({
  selector: "dz-flow-builder",
  imports: [NgTemplateOutlet, FlowGlyph, FlowPlus],
  styles: [HOST],
  template: `
    <ng-template
      #linkTpl
      let-pathId="pathId"
      let-afterId="afterId"
      let-at="at"
      let-end="end"
      let-dot="dot"
      let-flow="flow"
      let-label="label"
      let-expanded="expanded"
    >
      <div
        class="ui-flbc__link"
        [attr.data-end]="end ? '' : null"
        [attr.data-flow]="flow && flow !== 'idle' ? flow : null"
        [attr.style]="cssText({ '--ui-flbc-i': at })"
      >
        @if (dot) {
          <i class="ui-flbc__dot"></i>
        }
        <button
          type="button"
          class="ui-flbc__plus"
          [attr.aria-label]="label"
          aria-haspopup="menu"
          [attr.aria-expanded]="expanded"
          [disabled]="running()"
          (click)="openMenu(pathId, afterId, false, label, $event)"
        >
          <dz-flow-plus />
        </button>
      </div>
    </ng-template>

    <ng-template
      #itemTpl
      let-step="step"
      let-pathId="pathId"
      let-position="position"
      let-previous="previous"
    >
      <div class="ui-flbc__item">
        @if (beforeLink(step, pathId, previous); as before) {
          <ng-container *ngTemplateOutlet="linkTpl; context: before" />
        }
        <div
          class="ui-flbc__step"
          [attr.data-step]="step.id"
          [attr.data-kind]="pathId === null && position === 0 ? 'trigger' : step.kind"
          [attr.data-status]="toneOf(step) === 'idle' ? null : toneOf(step)"
          [attr.data-selected]="isPicked(step) ? '' : null"
          [attr.style]="cssText({ '--ui-flbc-i': atOf(step) })"
        >
          @if (canRemove(step, pathId, position)) {
            <button
              type="button"
              class="ui-flbc__remove"
              [attr.aria-label]="'Remove ' + step.title"
              (click)="remove(step.id)"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.5"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M6 6L18 18M18 6L6 18"></path>
              </svg>
            </button>
          }
          <button
            type="button"
            class="ui-flbc__card"
            [attr.aria-pressed]="isPicked(step)"
            [attr.aria-describedby]="tagId(step)"
            [attr.title]="titleOf(step)"
            (click)="select(step.id)"
            (keydown)="onCardKeyDown($event, step)"
          >
            <span class="ui-flbc__face">
              @if (toneOf(step) === "running") {
                <span class="ui-flbc__got" aria-hidden="true">
                  <span class="ui-flbc__floor">
                    <span class="ui-flbc__floor-turn">
                      <span class="ui-flbc__floor-rise"></span>
                    </span>
                  </span>
                  <span class="ui-flbc__gf ui-flbc__gf--color">
                    <span class="ui-flbc__gf-bleed">
                      <svg viewBox="0 0 2200 2200" aria-hidden="true">
                        <ellipse
                          cx="1100"
                          cy="1520"
                          rx="900"
                          ry="620"
                          fill="var(--ui-flbc-floor-2)"
                        ></ellipse>
                        <ellipse
                          cx="1100"
                          cy="1840"
                          rx="600"
                          ry="380"
                          fill="var(--ui-flbc-floor-1)"
                        ></ellipse>
                      </svg>
                    </span>
                  </span>
                  <span class="ui-flbc__gf ui-flbc__gf--light">
                    <span class="ui-flbc__gf-bleed">
                      <svg viewBox="0 0 2200 2200" aria-hidden="true">
                        <ellipse
                          cx="1100"
                          cy="1400"
                          rx="700"
                          ry="500"
                          fill="var(--ui-flbc-floor-3)"
                        ></ellipse>
                      </svg>
                    </span>
                  </span>
                </span>
              }
              <span class="ui-flbc__top">
                <span class="ui-flbc__tile">
                  @if (step.kind === "agent") {
                    <span
                      class="ui-flbc__mark"
                      [attr.data-busy]="toneOf(step) === 'running' ? '' : null"
                      aria-hidden="true"
                    >
                      @for (cell of markCells; track cell) {
                        <i
                          [attr.data-on]="onCells.has(cell) ? '' : null"
                          [attr.style]="markStyle(cell)"
                        ></i>
                      }
                    </span>
                  } @else {
                    <dz-flow-glyph [name]="step.icon ?? defaultIcon[step.kind]" />
                  }
                </span>
                <span class="ui-flbc__text">
                  <span class="ui-flbc__title" dir="auto">{{ step.title }}</span>
                  <span class="ui-flbc__detail" dir="auto">{{
                    step.detail || kindWord(step, pathId, position)
                  }}</span>
                </span>
                <span class="ui-flbc__tag" [attr.id]="tagId(step)" [attr.data-tone]="tagTone(step)">
                  @if (toneOf(step) === "running") {
                    <span class="ui-flbc__spin" aria-hidden="true"></span>
                  }
                  @if (toneOf(step) === "done") {
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M5 14L8.5 17.5L19 6.5"></path>
                    </svg>
                  }
                  @if (toneOf(step) === "failed") {
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="1.5"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M18 6L6.00081 17.9992M17.9992 18L6 6.00085"></path>
                    </svg>
                  }
                  {{ tagWord(step) }}
                </span>
              </span>
              <span
                class="ui-flbc__act"
                dir="auto"
                [attr.data-live]="toneOf(step) === 'running' ? '' : null"
                >{{ step.note || actTextOf(step, pathId, position) }}</span
              >
              <span class="ui-flbc__meter-row" aria-hidden="true">
                <span class="ui-flbc__meter" [attr.data-tone]="tagTone(step)">
                  <i></i>
                </span>
                <span class="ui-flbc__num">{{ timeOf(step.id, toneOf(step)) }}</span>
              </span>
            </span>
          </button>
        </div>
        @if (step.paths?.length) {
          <div class="ui-flbc__fork" [attr.style]="cssText({ '--ui-flbc-i': atOf(step) })">
            <i class="ui-flbc__dot"></i>
            <div class="ui-flbc__lanes">
              @for (path of step.paths; track path.id) {
                <div
                  class="ui-flbc__lane"
                  [attr.data-skipped]="status()[path.id] === 'skipped' ? '' : null"
                >
                  <span class="ui-flbc__path" [attr.title]="path.title" dir="auto">{{
                    path.title
                  }}</span>
                  @for (child of path.steps; track child.id; let pi = $index) {
                    <span style="display: contents">
                      <ng-container
                        *ngTemplateOutlet="
                          itemTpl;
                          context: itemContext(
                            child,
                            path.id,
                            pi,
                            pi === 0 ? null : path.steps[pi - 1]
                          )
                        "
                      />
                    </span>
                  }
                  <ng-container *ngTemplateOutlet="linkTpl; context: laneEndLink(path)" />
                </div>
              }
            </div>
          </div>
        }
      </div>
    </ng-template>

    <div
      #root
      [attr.class]="rootClass()"
      [attr.aria-label]="name()"
      [attr.data-selecting]="pick() ? '' : null"
      [attr.data-running]="running() ? '' : null"
      (keydown)="onRootKeyDown($event)"
      (pointerdown)="onRootPointerDown($event)"
    >
      <div class="ui-flbc__head">
        <div class="ui-flbc__name">
          <h3 [attr.title]="name()" dir="auto">{{ name() }}</h3>
          <span dir="auto">{{ stepCount(total()) }}</span>
        </div>
        @if (running() && hasStop()) {
          <button type="button" class="ui-flbc__run" (click)="onStop.emit()">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <rect x="7" y="7" width="10" height="10" rx="1.5"></rect>
            </svg>
            Stop
          </button>
        } @else if (hasRun()) {
          <button
            type="button"
            class="ui-flbc__run"
            data-solid=""
            [disabled]="running() || total() < 2"
            (click)="onRun.emit()"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M8 5.5V18.5L19 12L8 5.5Z"></path>
            </svg>
            {{ running() ? "Running…" : "Run test" }}
          </button>
        }
      </div>
      <div
        #canvas
        class="ui-flbc__canvas"
        [attr.data-panning]="panning() ? '' : null"
        [attr.style]="cssText({ height: height() + 'px' })"
        (pointerdown)="onPanStart($event)"
        (pointermove)="onPanMove($event)"
        (pointerup)="onPanEnd($event)"
        (pointercancel)="onPanEnd($event)"
      >
        <div class="ui-flbc__flow">
          @if (ownSteps().length === 0) {
            <button
              type="button"
              class="ui-flbc__start"
              aria-haspopup="menu"
              [attr.aria-expanded]="menu() !== null && menu()!.triggers"
              (click)="openMenu(null, null, true, 'Add a trigger', $event)"
            >
              <span class="ui-flbc__tile">
                <dz-flow-plus />
              </span>
              <span class="ui-flbc__text">
                <span class="ui-flbc__title" dir="auto">Add a trigger</span>
                <span class="ui-flbc__detail" dir="auto">What starts this workflow</span>
              </span>
            </button>
          } @else {
            @for (step of ownSteps(); track step.id; let position = $index) {
              <ng-container
                *ngTemplateOutlet="
                  itemTpl;
                  context: itemContext(
                    step,
                    null,
                    position,
                    position === 0 ? null : ownSteps()[position - 1]
                  )
                "
              />
            }
            @if (tailLink(); as tail) {
              <ng-container *ngTemplateOutlet="linkTpl; context: tail" />
            }
          }
        </div>
      </div>
      <footer class="ui-flbc__foot" role="status" aria-live="polite">
        @if (removed() !== null && !running()) {
          <span class="ui-flbc__note">
            Removed <b>{{ removed() }}</b>
          </span>
          <button type="button" class="ui-flbc__undo" (click)="undo()">
            <svg
              width="12"
              height="12"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M4 8H13A5 5 0 0 1 13 18H8"></path>
              <path d="M8 4L4 8L8 12"></path>
            </svg>
            Undo
          </button>
        } @else if (pill(); as status) {
          <span class="ui-flbc__note">
            <span class="ui-flbc__pill" [attr.data-tone]="status.tone">{{ status.badge }}</span>
            <span class="ui-flbc__note-text">{{ status.text }}</span>
          </span>
        } @else {
          <span class="ui-flbc__note" [attr.data-keys]="pick() ? '' : null">
            @if (pick()) {
              <kbd>⌥</kbd>
              <kbd>↑↓</kbd> moves · <kbd>⌫</kbd> removes · <kbd>Esc</kbd> deselects
            } @else if (total() > 0) {
              Add steps with the + on each line
            } @else {
              Start with what sets it off
            }
          </span>
        }
      </footer>
      @if (menu(); as open) {
        <div
          #menuPanel
          class="ui-flbc__menu"
          role="menu"
          tabindex="-1"
          [attr.aria-label]="open.label"
          [attr.data-up]="open.up ? '' : null"
          [attr.style]="cssText({ left: open.left + 'px', top: open.top + 'px' })"
          (keydown)="onMenuKeyDown($event)"
        >
          @for (
            template of menuChoices();
            track template.kind + "-" + template.title;
            let position = $index
          ) {
            <button
              type="button"
              role="menuitem"
              class="ui-flbc__item-btn"
              [attr.style]="cssText({ 'animation-delay': position * 18 + 'ms' })"
              (click)="choose(template)"
            >
              <span class="ui-flbc__menu-icon">
                <dz-flow-glyph [name]="template.icon ?? defaultIcon[template.kind]" />
              </span>
              <span class="ui-flbc__menu-text">
                <span>{{ template.title }}</span>
                @if (template.detail) {
                  <span>{{ template.detail }}</span>
                }
              </span>
            </button>
          }
        </div>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FlowBuilder {
  readonly name = input("Untitled workflow");
  readonly steps = input<FlowStep[]>();
  readonly defaultSteps = input<FlowStep[]>(NO_STEPS);
  readonly templates = input<FlowTemplate[]>(NO_TEMPLATES);
  readonly triggers = input<FlowTemplate[]>(NO_TEMPLATES);
  readonly status = input<Record<string, FlowStatus>>(NO_STATUS);
  readonly selected = input<string | null>();
  readonly defaultSelected = input<string | null>(null);
  readonly height = input(420);
  readonly className = input("");

  readonly onStepsChange = output<FlowStep[]>();
  readonly onSelect = output<string | null>();
  readonly onRun = output<void>();
  readonly onStop = output<void>();

  protected readonly markCells = CELLS;
  protected readonly onCells = ON_CELLS;
  protected readonly defaultIcon = DEFAULT_ICON;
  protected readonly stepCount = stepCount;
  private readonly uid = `fb-${String((uidSerial += 1))}`;
  private readonly ownPick = signal<string | null>(null);
  private readonly menu = signal<MenuState | null>(null);
  private readonly removed = signal<string | null>(null);
  private readonly panning = signal(false);
  private readonly undoStack = signal<FlowStep[][]>(NO_HISTORY);
  private readonly stampMap = signal<Map<string, Stamp>>(new Map());
  private pending: string | null = null;
  private anchor: HTMLElement | null = null;
  private drag: { x: number; y: number; left: number; top: number } | null = null;

  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  private readonly canvasRef = viewChild<ElementRef<HTMLElement>>("canvas");
  private readonly menuRef = viewChild<ElementRef<HTMLElement>>("menuPanel");

  private readonly own = useChange<FlowStep[]>(
    () => this.steps(),
    () => this.defaultSteps(),
    (next) => this.onStepsChange.emit(next),
  );
  protected readonly ownSteps = this.own.value;

  readonly pick = computed<string | null>(() => {
    const given = this.selected();
    return given === undefined ? this.ownPick() : given;
  });
  readonly running = computed(() =>
    Object.values(this.status()).some((tone) => tone === "running"),
  );
  readonly order = computed(() => orderOf(this.own.value()));
  readonly index = computed(() => indexOf(this.own.value()));
  protected readonly total = computed(() => this.order().length);
  private readonly now = useNow(this.running, () => undefined, 100);

  protected readonly rootClass = computed(() => cn("ui-flbc", this.className()));
  protected readonly menuChoices = computed(() => {
    const open = this.menu();
    if (!open) return NO_TEMPLATES;
    const startChoices = this.triggers().length ? this.triggers() : this.templates();
    return open.triggers ? startChoices : this.templates();
  });

  protected readonly pill = computed<{
    tone: string;
    badge: string;
    text: string;
  } | null>(() => {
    const running = this.running();
    let runningStep: FlowStep | null = null;
    let failedStep: FlowStep | null = null;
    let doneSteps = 0;
    for (const id of this.order()) {
      const tone = this.status()[id];
      if (tone === "running" && !runningStep) runningStep = findStep(this.own.value(), id);
      if (tone === "failed" && !failedStep) failedStep = findStep(this.own.value(), id);
      if (tone === "done") doneSteps += 1;
    }
    const total = this.total();
    const allDone =
      !running &&
      total > 0 &&
      this.order().every((id) => {
        const tone = this.status()[id];
        return tone !== undefined && tone !== "idle";
      });
    if (running) {
      return { tone: "info", badge: "Running", text: runningStep?.title ?? "" };
    }
    if (failedStep) return { tone: "alert", badge: "Failed", text: `at ${failedStep.title}` };
    if (allDone) return { tone: "ok", badge: "Passed", text: `${stepCount(doneSteps)} ran` };
    return null;
  });

  constructor() {
    // Keep the clock stamps aligned with each status update.
    effect(() => {
      const status = this.status();
      const at = Date.now();
      const prev = untracked(() => this.stampMap());
      let next: Map<string, Stamp> | undefined;
      for (const [id, tone] of Object.entries(status)) {
        const stamp = (next ?? prev).get(id);
        if (tone === "running" && !stamp) {
          next ??= new Map(prev);
          next.set(id, { start: at });
        }
        if (tone === "done" || tone === "failed") {
          if (!stamp) {
            next ??= new Map(prev);
            next.set(id, { start: at, end: at });
          } else if (stamp.end === undefined) {
            next ??= new Map(prev);
            next.set(id, { start: stamp.start, end: at });
          }
        }
      }
      if (next) this.stampMap.set(next);
    });

    effect((onCleanup) => {
      const value = this.removed();
      if (value === null) return;
      const id = setTimeout(() => this.removed.set(null), 6000);
      onCleanup(() => clearTimeout(id));
    });

    effect(() => {
      const steps = this.own.value();
      const id = this.pending;
      this.pending = null;
      if (!id || steps.length === 0) return;
      this.focusCard(id);
    });

    effect(() => {
      if (!this.menu()) return;
      this.menuRef()?.nativeElement.querySelector<HTMLButtonElement>(".ui-flbc__item-btn")?.focus();
    });

    // Opens centred on the flow.
    afterRenderEffect(() => {
      this.height();
      const canvas = this.canvasRef()?.nativeElement;
      if (!canvas) return;
      canvas.scrollLeft = Math.max(0, (canvas.scrollWidth - canvas.clientWidth) / 2);
      canvas.scrollTop = Math.max(0, (canvas.scrollHeight - canvas.clientHeight) / 2);
    });
  }

  protected cssText = cssText;

  private isObserved(out: OutputEmitterRef<unknown>): boolean {
    // Angular keeps template subscriptions on the emitter's private listener
    // list; the public OutputEmitterRef API exposes no observation flag.
    const emitter = out as unknown as { listeners: unknown[] | null };
    return emitter.listeners !== null;
  }

  protected hasRun(): boolean {
    return this.isObserved(this.onRun);
  }

  protected hasStop(): boolean {
    return this.isObserved(this.onStop);
  }

  protected atOf(step: FlowStep): number {
    return this.index().get(step.id) ?? 0;
  }

  protected toneOf(step: FlowStep): FlowStatus {
    return this.status()[step.id] ?? "idle";
  }

  protected tagTone(step: FlowStep): FlowStatus | null {
    const tone = this.toneOf(step);
    return tone === "running" || tone === "done" || tone === "failed" ? tone : null;
  }

  protected tagWord(step: FlowStep): string {
    const tone = this.toneOf(step);
    return tone === "idle" ? KIND_WORD[step.kind] : STATUS_WORD[tone];
  }

  protected tagId(step: FlowStep): string {
    return `${this.uid}-${step.id}-st`;
  }

  protected isPicked(step: FlowStep): boolean {
    return this.pick() === step.id;
  }

  protected titleOf(step: FlowStep): string {
    return step.detail ? `${step.title} – ${step.detail}` : step.title;
  }

  protected kindWord(step: FlowStep, pathId: string | null, position: number): string {
    return KIND_WORD[pathId === null && position === 0 ? "trigger" : step.kind];
  }

  protected actTextOf(step: FlowStep, pathId: string | null, position: number): string {
    return actText(step, pathId === null && position === 0);
  }

  protected canRemove(step: FlowStep, pathId: string | null, position: number): boolean {
    if (!this.isPicked(step) || this.running()) return false;
    if (pathId === null && position === 0 && this.own.value().length > 1) return false;
    return true;
  }

  protected markStyle(cell: number): string {
    const delay = (Math.floor(cell / 3) + (cell % 3)) * 120;
    return cssText({ "animation-delay": `${delay}ms` });
  }

  protected timeOf(id: string, tone: FlowStatus): string {
    const stamp = this.stampMap().get(id);
    const now = this.now();
    if (!stamp) return tone === "idle" || tone === "skipped" ? "–" : "";
    if (tone === "running") return msLabel(now - stamp.start);
    if (tone === "done" || tone === "failed") return msLabel((stamp.end ?? now) - stamp.start);
    return "–";
  }

  protected isExpanded(pathId: string | null, afterId: string | null): boolean {
    const open = this.menu();
    return open !== null && open.pathId === pathId && open.afterId === afterId;
  }

  protected itemContext(
    step: FlowStep,
    pathId: string | null,
    position: number,
    previous: FlowStep | null,
  ): {
    step: FlowStep;
    pathId: string | null;
    position: number;
    previous: FlowStep | null;
  } {
    return { step, pathId, position, previous };
  }

  protected beforeLink(
    step: FlowStep,
    pathId: string | null,
    previous: FlowStep | null,
  ): LinkContext | null {
    if (!step) return null;
    if (previous === null && pathId === null) return null;
    const afterId = previous?.id ?? null;
    const tone = this.toneOf(step);
    const flow =
      previous === null ? (tone === "idle" ? undefined : tone) : (this.status()[step.id] ?? "idle");
    return {
      pathId,
      afterId,
      at: this.atOf(step),
      end: false,
      dot: previous !== null,
      flow,
      label:
        previous === null
          ? `Add a step at the start of ${pathTitle(pathId)}`
          : `Add a step after ${previous.title}`,
      expanded: this.isExpanded(pathId, afterId),
    };
  }

  protected laneEndLink(path: FlowPath): LinkContext {
    const lane = path.steps;
    const last = lane[lane.length - 1];
    return {
      pathId: path.id,
      afterId: last?.id ?? null,
      at: this.total(),
      end: true,
      dot: lane.length > 0,
      flow: last ? (this.status()[last.id] ?? "idle") : "idle",
      label: last ? `Add a step after ${last.title}` : `Add a step to ${path.title}`,
      expanded: this.isExpanded(path.id, last?.id ?? null),
    };
  }

  protected tailLink(): LinkContext | null {
    const own = this.own.value();
    const last = own[own.length - 1];
    if (!last) return null;
    if (last.kind === "branch" && last.paths?.length) return null;
    return {
      pathId: null,
      afterId: last.id,
      at: this.total(),
      end: true,
      dot: true,
      flow: this.status()[last.id] ?? "idle",
      label: `Add a step after ${last.title}`,
      expanded: this.isExpanded(null, last.id),
    };
  }

  protected select(id: string | null): void {
    if (this.selected() === undefined) this.ownPick.set(id);
    this.onSelect.emit(id);
  }

  private commit(next: FlowStep[], focus: string | null): void {
    this.undoStack.update((prev) => [...prev.slice(-19), this.own.value()]);
    this.own.set(next);
    this.pending = focus;
  }

  protected undo(): void {
    const history = this.undoStack();
    const previous = history[history.length - 1];
    if (!previous) return;
    this.undoStack.set(history.slice(0, -1));
    this.own.set(previous);
    this.removed.set(null);
    const picked = this.pick();
    if (picked && !findStep(previous, picked)) this.select(null);
  }

  private add(template: FlowTemplate, pathId: string | null, afterId: string | null): void {
    const step: FlowStep = {
      id: nextId(template.kind),
      kind: template.kind,
      title: template.title,
      detail: template.detail,
      icon: template.icon,
      paths: pathTemplate(template),
    };
    this.commit(insertStep(this.own.value(), pathId, afterId, step), step.id);
    this.select(step.id);
  }

  protected remove(id: string): void {
    const own = this.own.value();
    const step = findStep(own, id);
    if (!step) return;
    const order = this.order();
    const at = order.indexOf(id);
    const focus = at > 0 ? (order[at - 1] ?? null) : (order[at + 1] ?? null);
    this.commit(removeStep(own, id), focus);
    this.removed.set(step.title);
    if (this.pick() === id) this.select(null);
  }

  private move(id: string, delta: number): void {
    const own = this.own.value();
    const step = findStep(own, id);
    if (!step) return;
    const moved = moveStep(own, id, delta);
    if (moved === own) return;
    this.commit(moved, id);
  }

  private focusCard(id: string | null): void {
    if (!id) return;
    const root = this.rootRef()?.nativeElement;
    const step = id.replace(/["\\]/g, "\\$&");
    root
      ?.querySelector<HTMLButtonElement>(`.ui-flbc__step[data-step="${step}"] .ui-flbc__card`)
      ?.focus();
  }

  protected onCardKeyDown(event: KeyboardEvent, step: FlowStep): void {
    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown")) {
      event.preventDefault();
      this.move(step.id, event.key === "ArrowUp" ? -1 : 1);
      return;
    }
    if (event.key === "Backspace" || event.key === "Delete") {
      event.preventDefault();
      this.remove(step.id);
      return;
    }
    if (
      event.key !== "ArrowUp" &&
      event.key !== "ArrowDown" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    event.preventDefault();
    const order = this.order();
    const at = order.indexOf(step.id);
    if (event.key === "Home") this.focusCard(order[0] ?? null);
    else if (event.key === "End") this.focusCard(order[order.length - 1] ?? null);
    else if (event.key === "ArrowDown") this.focusCard(order[at + 1] ?? step.id);
    else this.focusCard(order[at - 1] ?? step.id);
  }

  protected onRootKeyDown(event: KeyboardEvent): void {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      this.undo();
      return;
    }
    if (event.key === "Escape") {
      if (this.menu()) this.closeMenu(true);
      else if (this.pick()) this.select(null);
    }
  }

  protected onMenuKeyDown(event: KeyboardEvent): void {
    const panel = this.menuRef()?.nativeElement;
    const items = Array.from(
      panel?.querySelectorAll<HTMLButtonElement>(".ui-flbc__item-btn") ?? [],
    );
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.closeMenu(true);
      return;
    }
    if (!items.length) return;
    const at = items.findIndex((item) => item === document.activeElement);
    let next = at;
    if (event.key === "ArrowDown") next = at + 1 >= items.length ? 0 : at + 1;
    else if (event.key === "ArrowUp") next = at <= 0 ? items.length - 1 : at - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else return;
    event.preventDefault();
    items[next]?.focus();
  }

  protected onRootPointerDown(event: PointerEvent): void {
    if (!this.menu()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (this.menuRef()?.nativeElement.contains(target)) return;
    if (target.closest(".ui-flbc__plus, .ui-flbc__start")) return;
    this.closeMenu(false);
  }

  protected onPanStart(event: PointerEvent): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || event.button !== 0) return;
    if (event.target instanceof Element && event.target.closest("button")) return;
    this.drag = {
      x: event.clientX,
      y: event.clientY,
      left: canvas.scrollLeft,
      top: canvas.scrollTop,
    };
    if (typeof canvas.setPointerCapture === "function") canvas.setPointerCapture(event.pointerId);
    this.panning.set(true);
  }

  protected onPanMove(event: PointerEvent): void {
    const canvas = this.canvasRef()?.nativeElement;
    if (!canvas || !this.drag) return;
    canvas.scrollLeft = this.drag.left - (event.clientX - this.drag.x);
    canvas.scrollTop = this.drag.top - (event.clientY - this.drag.y);
  }

  protected onPanEnd(event: PointerEvent): void {
    const canvas = this.canvasRef()?.nativeElement;
    this.drag = null;
    this.panning.set(false);
    if (
      canvas &&
      typeof canvas.hasPointerCapture === "function" &&
      typeof canvas.releasePointerCapture === "function" &&
      canvas.hasPointerCapture(event.pointerId)
    ) {
      canvas.releasePointerCapture(event.pointerId);
    }
  }

  protected openMenu(
    pathId: string | null,
    afterId: string | null,
    fromTriggers: boolean,
    label: string,
    event: Event,
  ): void {
    const root = this.rootRef()?.nativeElement;
    if (!root) return;
    const target = event.target instanceof Element ? event.target : null;
    const element =
      (target?.closest("button") as HTMLElement | null) ??
      (event.currentTarget instanceof HTMLElement ? event.currentTarget : root);
    this.anchor = element;
    const rootRect = root.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    const width = Math.min(248, Math.max(0, rootRect.width - 16));
    const left = Math.max(8, Math.min(rect.left - rootRect.left - 12, rootRect.width - width - 8));
    let top = rect.bottom - rootRect.top + 6;
    const up = top + 300 > rootRect.height;
    if (up) top = Math.max(8, rect.top - rootRect.top - 6 - 300);
    this.menu.set({ pathId, afterId, triggers: fromTriggers, label, left, top, up });
  }

  private closeMenu(refocus: boolean): void {
    const anchor = this.anchor;
    this.anchor = null;
    this.menu.set(null);
    if (refocus) anchor?.focus();
  }

  protected choose(template: FlowTemplate): void {
    const open = this.menu();
    if (!open) return;
    this.closeMenu(false);
    this.add(template, open.pathId, open.afterId);
  }
}

function pathTitle(pathId: string | null): string {
  return pathId ?? "the flow";
}
