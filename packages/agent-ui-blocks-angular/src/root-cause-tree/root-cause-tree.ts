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
  output,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { Button } from "@danzatsu/agent-ui-angular/button";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/root-cause-tree/root-cause-tree.css";

export type CauseStatus = "open" | "checking" | "ruled-out" | "confirmed";
export type CauseGate = "or" | "and";
export type CauseAction = "fix" | "retry";

export interface CauseEvidence {
  kind: string;
  source?: string;
  content: string;
}

export interface Cause {
  id: string;
  title: string;
  detail?: string;
  icon?: TemplateRef<unknown>;
  files?: readonly string[];
  gate?: CauseGate;
  status?: CauseStatus;
  result?: string;
  evidence?: CauseEvidence;
  at?: number;
  children?: readonly Cause[];
}

export interface RootCauseTreeProps {
  failure: Cause & { detail?: string };
  onAction?: (cause: Cause, action: CauseAction) => void;
  renderTime?: (ms: number) => string;
  title?: string;
  className?: string;
}

const STATUS_WORD: Record<CauseStatus, string> = {
  open: "Not checked",
  checking: "Checking",
  "ruled-out": "Ruled out",
  confirmed: "Confirmed",
};

const CARD_HEIGHT = 84;
const COL_GAP = 12;
const ROW_GAP = 44;
const ROW_STEP = 128;
/** The horizontal run of an edge sits this far below the parent's bottom edge. */
const RUN_INSET = ROW_GAP * 0.62;
const ELBOW = 8;
const TEXT_MAX_ROOT = 300;
const TEXT_MAX_HYPOTHESIS = 232;
const WIDTH_MIN_ROOT = 204;
const WIDTH_MIN_HYPOTHESIS = 150;
const WIDTH_GROW = 184;
const ICON_CHROME = 47;
const PLAIN_CHROME = 22;

const FALLBACK_FONT =
  'Inter, InterVariable, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const textWidths = new Map<string, number>();
let measuring: CanvasRenderingContext2D | null | undefined;

function textWidth(text: string, root: boolean): number {
  const key = `${+root}${text}`;
  const hit = textWidths.get(key);
  if (hit !== undefined) return hit;
  if (measuring === undefined) {
    measuring =
      typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
  }
  let width = text.length * 7.4;
  if (measuring) {
    measuring.font = `500 13px ${FALLBACK_FONT}`;
    width = measuring.measureText(text).width;
  }
  textWidths.set(key, width);
  return width;
}

function statusOf(cause: Cause): CauseStatus {
  return cause.status ?? "open";
}

function kidsOf(cause: Cause): readonly Cause[] {
  return cause.children ?? [];
}

function isRootCause(cause: Cause): boolean {
  return statusOf(cause) === "confirmed" && kidsOf(cause).length === 0;
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

const defaultRenderTime = (ms: number) => {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds >= 3600) {
    return `${Math.floor(seconds / 3600)}:${pad(Math.floor((seconds % 3600) / 60))}:${pad(seconds % 60)}`;
  }
  return `${Math.floor(seconds / 60)}:${pad(seconds % 60)}`;
};

function tally(count: number): string {
  return `${count} ${count === 1 ? "hypothesis" : "hypotheses"}`;
}

function summarize(hypotheses: number, ruledOut: number, narrow: boolean): string {
  if (hypotheses === 0) return "No hypotheses yet";
  if (narrow) return `${ruledOut}/${hypotheses} ruled out`;
  return `${tally(hypotheses)} · ${ruledOut} ruled out`;
}

interface PlacedNode {
  id: string;
  cause: Cause;
  depth: number;
  parent?: PlacedNode;
  kids: PlacedNode[];
  siblings: PlacedNode[];
  index: number;
  cx: number;
  y: number;
  width: number;
  span: number;
  path: boolean;
}

interface Layout {
  nodes: PlacedNode[];
  width: number;
  height: number;
  depth: number;
}

function countLeaves(cause: Cause): number {
  const kids = kidsOf(cause);
  if (kids.length === 0) return 1;
  return kids.reduce((total, kid) => total + countLeaves(kid), 0);
}

function buildLayout(failure: Cause, containerWidth: number): Layout {
  const depthWidths: number[] = [];
  const measure = (cause: Cause, depth: number) => {
    const chrome = cause.icon ? ICON_CHROME : PLAIN_CHROME;
    const width = Math.min(
      depth === 0 ? TEXT_MAX_ROOT : TEXT_MAX_HYPOTHESIS,
      Math.ceil(textWidth(cause.title, depth === 0) + chrome),
    );
    depthWidths[depth] = Math.max(
      depthWidths[depth] ?? 0,
      width,
      depth === 0 ? WIDTH_MIN_ROOT : WIDTH_MIN_HYPOTHESIS,
    );
    for (const kid of kidsOf(cause)) measure(kid, depth + 1);
  };
  measure(failure, 0);

  const widest = depthWidths.length > 1 ? Math.max(...(depthWidths.slice(1) as number[])) : 0;
  let hypothesisWidth = widest;
  if (containerWidth > 0 && widest > 0) {
    const leaves = Math.max(1, countLeaves(failure));
    const budget = Math.floor((containerWidth - (leaves - 1) * COL_GAP) / leaves);
    hypothesisWidth = Math.max(
      WIDTH_MIN_HYPOTHESIS,
      Math.min(budget, Math.max(WIDTH_GROW, widest)),
    );
  }
  for (let depth = 1; depth < depthWidths.length; depth++) {
    depthWidths[depth] = hypothesisWidth;
  }

  const spans = new Map<Cause, number>();
  const spanOf = (cause: Cause, depth: number): number => {
    const kids = kidsOf(cause);
    let children = 0;
    kids.forEach((kid, index) => {
      children += spanOf(kid, depth + 1) + (index > 0 ? COL_GAP : 0);
    });
    const span = Math.max(depthWidths[depth] ?? 0, children);
    spans.set(cause, span);
    return span;
  };
  spanOf(failure, 0);

  const nodes: PlacedNode[] = [];
  const place = (
    cause: Cause,
    depth: number,
    start: number,
    parent: PlacedNode | undefined,
    siblings: PlacedNode[],
    index: number,
  ): PlacedNode => {
    const span = spans.get(cause) ?? 0;
    const width = depthWidths[depth] ?? 0;
    const node: PlacedNode = {
      id: cause.id,
      cause,
      depth,
      parent,
      kids: [],
      siblings,
      index,
      cx: start + span / 2,
      y: depth * ROW_STEP,
      width,
      span,
      path: false,
    };
    nodes.push(node);
    const kids = kidsOf(cause);
    let kidsSpan = 0;
    kids.forEach((kid, i) => {
      kidsSpan += spans.get(kid) ?? 0;
      if (i > 0) kidsSpan += COL_GAP;
    });
    let x = start + (span - kidsSpan) / 2;
    node.kids = kids.map((kid, i) => {
      const child = place(kid, depth + 1, x, node, [], i);
      x += (spans.get(kid) ?? 0) + COL_GAP;
      return child;
    });
    for (const child of node.kids) child.siblings = node.kids;
    return node;
  };
  place(failure, 0, 0, undefined, [], 0);
  const rootNode = nodes[0];
  if (rootNode) rootNode.siblings = [rootNode];

  for (const node of nodes) {
    if (statusOf(node.cause) !== "confirmed" || node.depth === 0) continue;
    let track: PlacedNode | undefined = node;
    while (track) {
      track.path = true;
      track = track.parent;
    }
  }

  return {
    nodes,
    width: spans.get(failure) ?? 0,
    height: depthWidths.length * ROW_STEP - ROW_GAP,
    depth: depthWidths.length - 1,
  };
}

function edgePath(node: PlacedNode, parent: PlacedNode): string {
  const run = parent.y + CARD_HEIGHT + RUN_INSET;
  const bottom = parent.y + CARD_HEIGHT;
  if (Math.abs(node.cx - parent.cx) < 1) {
    return `M${round(node.cx)} ${round(node.y)}V${round(bottom)}`;
  }
  const direction = Math.sign(parent.cx - node.cx);
  const elbow = Math.min(ELBOW, Math.abs(parent.cx - node.cx) / 2, node.y - run, run - bottom);
  return [
    `M${round(node.cx)} ${round(node.y)}`,
    `V${round(run + elbow)}`,
    `Q${round(node.cx)} ${round(run)} ${round(node.cx + direction * elbow)} ${round(run)}`,
    `H${round(parent.cx - direction * elbow)}`,
    `Q${round(parent.cx)} ${round(run)} ${round(parent.cx)} ${round(run - elbow)}`,
    `V${round(bottom)}`,
  ].join("");
}

function gather(root: Cause): Cause[] {
  const out: Cause[] = [];
  const walk = (cause: Cause) => {
    out.push(cause);
    for (const kid of kidsOf(cause)) walk(kid);
  };
  walk(root);
  return out;
}

function fileName(path: string | undefined): string {
  if (path === undefined) return "";
  let name = path;
  for (const part of path.split("/")) {
    if (part) name = part;
  }
  return name;
}

/** Angular exposes no public "is bound" flag on outputs; the emitter keeps its subscriptions here. */
function hasListeners(output: unknown): boolean {
  if (typeof output !== "object" || output === null || !("listeners" in output)) return false;
  const listeners = output.listeners;
  return Array.isArray(listeners) && listeners.length > 0;
}

@Component({
  selector: "dz-root-cause-tree",
  imports: [NgTemplateOutlet, Button],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="rootClass()" [attr.data-narrow]="narrow() ? '' : null">
      <header class="ui-rctc__head">
        <span class="ui-rctc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M8 5.2v2.3M4 10.5V8.6h8v1.9"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.45"
            />
            <rect x="5.4" y="1.6" width="5.2" height="3.6" rx="1.2" fill="currentColor" />
            <circle cx="4" cy="12.4" r="1.9" fill="currentColor" />
            <circle cx="12" cy="12.4" r="1.9" fill="currentColor" />
          </svg>
        </span>
        <span class="ui-rctc__title" dir="auto">{{ titleText() }}</span>
        <span
          class="ui-rctc__live"
          [attr.data-on]="checking() ? '' : null"
          [attr.aria-hidden]="checking() ? null : 'true'"
        >
          <svg
            class="ui-rctc__spin"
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
          Investigating
        </span>
        <span class="ui-rctc__sum" aria-live="polite">{{ summary() }}</span>
      </header>
      <div
        #tree
        class="ui-rctc__tree"
        role="tree"
        [attr.aria-label]="'Why ' + failure().title"
        [attr.style]="treeStyle()"
        (keydown)="onKeyDown($event)"
      >
        @if (!narrow()) {
          <svg
            class="ui-rctc__lines"
            [attr.width]="width() || layout().width"
            [attr.height]="layout().height"
            aria-hidden="true"
          >
            @for (node of links(); track node.id) {
              <path
                class="ui-rctc__line"
                [attr.data-status]="statusOf(node.cause)"
                [attr.d]="edgePath(node)"
                [attr.transform]="'translate(' + offset() + ' 0)'"
              />
            }
            @for (node of pathLinks(); track node.id) {
              <path
                class="ui-rctc__line ui-rctc__line--path"
                [attr.d]="edgePath(node)"
                pathLength="1"
                [attr.transform]="'translate(' + offset() + ' 0)'"
                [attr.style]="pathStyle(node)"
              />
            }
          </svg>
          @for (node of gateNodes(); track node.id) {
            <span
              class="ui-rctc__gate"
              [attr.data-path]="node.kids.some(hasPath) ? '' : null"
              [attr.style]="gateStyle(node)"
              [attr.title]="gateTitle(node.cause)"
            >
              {{ gateText(node.cause) }}
            </span>
          }
        }
        @for (node of layout().nodes; track node.id) {
          <div
            role="treeitem"
            [attr.aria-level]="node.depth + 1"
            [attr.aria-setsize]="node.siblings.length"
            [attr.aria-posinset]="node.index + 1"
            [attr.aria-selected]="selected().id === node.cause.id"
            [attr.aria-label]="labelOf(node)"
            [attr.tabindex]="focusedId() === node.cause.id ? 0 : -1"
            [attr.data-id]="node.cause.id"
            [attr.data-status]="cardStatus(node)"
            [attr.data-root]="node.depth === 0 ? '' : null"
            [attr.data-path]="node.path ? '' : null"
            [attr.data-dim]="pickedId() !== null && pickedId() !== node.cause.id ? '' : null"
            class="ui-rctc__card"
            [attr.style]="cardStyle(node)"
            (focus)="focusId.set(node.cause.id)"
            (click)="select(node.cause)"
          >
            <span class="ui-rctc__card-top">
              @if (node.cause.icon) {
                <span class="ui-rctc__tile">
                  <ng-container *ngTemplateOutlet="node.cause.icon" />
                </span>
              }
              <span class="ui-rctc__name" dir="auto" [attr.title]="node.cause.title">
                {{ node.cause.title }}
              </span>
              @if (narrow() && node.kids.length > 0) {
                <span class="ui-rctc__gate ui-rctc__gate--inline">{{ gateText(node.cause) }}</span>
              }
            </span>
            <span class="ui-rctc__files">
              @if ((node.cause.files ?? []).length > 0) {
                <span class="ui-rctc__file" [attr.title]="filesTitle(node.cause)">
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path
                      d="M2.4 1.9c0-.55.45-1 1-1h3.4l2.8 2.8v6.4c0 .55-.45 1-1 1H3.4c-.55 0-1-.45-1-1Z"
                      fill="currentColor"
                      opacity="0.45"
                    />
                    <path d="M6.8.9v1.9c0 .5.4.9.9.9h1.9Z" fill="currentColor" />
                  </svg>
                  <span class="ui-rctc__file-name">{{ firstName(node.cause) }}</span>
                </span>
              }
              @if ((node.cause.files ?? []).length > 1) {
                <span class="ui-rctc__file-more">+{{ (node.cause.files ?? []).length - 1 }}</span>
              }
            </span>
            <span class="ui-rctc__meta">
              <span class="ui-rctc__glyph">
                @switch (cardStatus(node)) {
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
                        strokeWidth="2.2"
                      />
                      <path
                        d="M12 16.8V17"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeWidth="2.6"
                      />
                    </svg>
                  }
                  @case ("checking") {
                    <svg
                      class="ui-rctc__spin"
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
                  }
                  @case ("ruled-out") {
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M18 6L6 18M6 6l12 12"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  }
                  @case ("confirmed") {
                    <svg width="10" height="10" viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="12" cy="12" r="7" fill="currentColor" />
                    </svg>
                  }
                  @default {
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="2.4" />
                    </svg>
                  }
                }
              </span>
              @if (node.depth === 0) {
                <span class="ui-rctc__badge" data-kind="failed">Failed</span>
                <span class="ui-rctc__detail" dir="auto">{{ node.cause.detail }}</span>
                @if (found()) {
                  <span class="ui-rctc__badge" data-kind="found">Cause found</span>
                } @else if (checking()) {
                  <span class="ui-rctc__state ui-rctc__state--live">Investigating</span>
                }
              } @else if (isRootCause(node.cause)) {
                <span class="ui-rctc__badge" data-kind="root">Root cause</span>
              } @else {
                <span
                  [attr.class]="stateClass(node.cause)"
                  [attr.data-status]="statusOf(node.cause)"
                >
                  {{ statusWord(node.cause) }}
                  @if (timed(node.cause)) {
                    · {{ time(node.cause) }}
                  }
                </span>
              }
            </span>
          </div>
        }
      </div>
      <section
        class="ui-rctc__panel"
        aria-label="Evidence"
        aria-live="polite"
        [attr.data-status]="selectedStatus()"
        [attr.style]="panelStyle()"
      >
        <div #panel class="ui-rctc__panel-in">
          <div class="ui-rctc__panel-head">
            @if (selected().icon) {
              <span class="ui-rctc__tile">
                <ng-container *ngTemplateOutlet="selected().icon" />
              </span>
            } @else {
              <span class="ui-rctc__glyph">
                @switch (selectedStatus()) {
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
                        strokeWidth="2.2"
                      />
                      <path
                        d="M12 16.8V17"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeWidth="2.6"
                      />
                    </svg>
                  }
                  @case ("checking") {
                    <svg
                      class="ui-rctc__spin"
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
                  }
                  @case ("ruled-out") {
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path
                        d="M18 6L6 18M6 6l12 12"
                        stroke="currentColor"
                        strokeWidth="2.6"
                        strokeLinecap="round"
                      />
                    </svg>
                  }
                  @case ("confirmed") {
                    <svg width="10" height="10" viewBox="0 0 24 24" aria-hidden="true">
                      <circle cx="12" cy="12" r="7" fill="currentColor" />
                    </svg>
                  }
                  @default {
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="2.4" />
                    </svg>
                  }
                }
              </span>
            }
            <span class="ui-rctc__panel-name" dir="auto">{{ selected().title }}</span>
            @if (selected().id !== failure().id) {
              <span class="ui-rctc__panel-meta">
                {{ isRootCause(selected()) ? "Root cause" : statusWord(selected()) }}
                @if (timed(selected())) {
                  · {{ time(selected()) }}
                }
              </span>
            }
          </div>
          <p [attr.class]="resultClass()">{{ selected().result || quiet() }}</p>
          @if ((selected().files ?? []).length > 0) {
            <ul class="ui-rctc__panel-files" aria-label="Files">
              @for (file of selected().files ?? []; track $index) {
                <li class="ui-rctc__file" [attr.title]="file">
                  <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
                    <path
                      d="M2.4 1.9c0-.55.45-1 1-1h3.4l2.8 2.8v6.4c0 .55-.45 1-1 1H3.4c-.55 0-1-.45-1-1Z"
                      fill="currentColor"
                      opacity="0.45"
                    />
                    <path d="M6.8.9v1.9c0 .5.4.9.9.9h1.9Z" fill="currentColor" />
                  </svg>
                  <span class="ui-rctc__file-name" dir="auto">{{ file }}</span>
                </li>
              }
            </ul>
          }
          @if (selected().evidence; as evidence) {
            <div class="ui-rctc__evidence">
              <span class="ui-rctc__label">
                {{ evidence.kind }}
                @if (evidence.source) {
                  <span class="ui-rctc__source">{{ evidence.source }}</span>
                }
              </span>
              <pre class="ui-rctc__code" tabindex="0" [attr.aria-label]="evidence.kind">{{
                evidence.content
              }}</pre>
            </div>
          }
          @if (canAct()) {
            <div class="ui-rctc__actions">
              <dz-button
                [unstyled]="true"
                type="button"
                className="ui-rctc__btn"
                (onAction)="act('retry')"
              >
                Retry from here
              </dz-button>
              <dz-button
                [unstyled]="true"
                type="button"
                className="ui-rctc__btn ui-rctc__btn--primary"
                (onAction)="act('fix')"
              >
                Fix it
              </dz-button>
            </div>
          }
        </div>
      </section>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RootCauseTree {
  readonly failure = input.required<Cause & { detail?: string }>();
  readonly renderTime = input<(ms: number) => string>(defaultRenderTime);
  readonly title = input("Root cause");
  readonly className = input("");
  readonly onAction = output<{ cause: Cause; action: CauseAction }>();

  private readonly tree = viewChild<ElementRef<HTMLDivElement>>("tree");
  private readonly panel = viewChild<ElementRef<HTMLDivElement>>("panel");

  protected readonly width = signal(0);
  protected readonly pickedId = signal<string | null>(null);
  protected readonly focusId = signal<string | null>(null);
  protected readonly panelHeight = signal<number | undefined>(undefined);

  protected readonly layout = computed(() => buildLayout(this.failure(), this.width()));
  protected readonly narrow = computed(
    () => this.width() > 0 && this.width() < this.layout().width,
  );
  protected readonly rootClass = computed(() => cn("ui-rctc", this.className()));
  protected readonly titleText = computed(() => this.title());

  private readonly all = computed(() => gather(this.failure()));
  private readonly byId = computed(() => new Map(this.all().map((cause) => [cause.id, cause])));
  private readonly hypotheses = computed(() =>
    this.all().filter((cause) => cause.id !== this.failure().id),
  );
  protected readonly selected = computed<Cause>(() => {
    const picked = this.byId().get(this.pickedId() ?? "");
    if (picked) return picked;
    const checking = this.all().find((cause) => statusOf(cause) === "checking");
    if (checking) return checking;
    const root = this.hypotheses().find(isRootCause);
    return root ?? this.failure();
  });
  protected readonly focusedId = computed(
    () => this.byId().get(this.focusId() ?? "")?.id ?? this.failure().id,
  );
  protected readonly ruledOut = computed(
    () => this.hypotheses().filter((cause) => statusOf(cause) === "ruled-out").length,
  );
  protected readonly checking = computed(() =>
    this.hypotheses().some((cause) => statusOf(cause) === "checking"),
  );
  protected readonly found = computed(() =>
    kidsOf(this.failure()).some((cause) => statusOf(cause) === "confirmed"),
  );
  protected readonly selectedStatus = computed<CauseStatus | "failed">(() =>
    this.selected().id === this.failure().id ? "failed" : statusOf(this.selected()),
  );
  protected readonly canAct = computed(
    () => hasListeners(this.onAction) && isRootCause(this.selected()),
  );
  protected readonly links = computed(() => this.layout().nodes.filter((node) => node.depth > 0));
  protected readonly pathLinks = computed(() =>
    this.layout().nodes.filter((node) => node.depth > 0 && node.path),
  );
  protected readonly gateNodes = computed(() =>
    this.layout().nodes.filter((node) => node.kids.length > 0),
  );
  protected readonly offset = computed(() =>
    Math.max(0, ((this.width() || this.layout().width) - this.layout().width) / 2),
  );
  protected readonly summary = computed(() =>
    summarize(this.hypotheses().length, this.ruledOut(), this.narrow()),
  );
  protected readonly quiet = computed(() => {
    const selected = this.selected();
    if (selected.id === this.failure().id) {
      if (this.found()) return "";
      return this.hypotheses().length > 0
        ? `${tally(this.hypotheses().length)} to check.`
        : "No hypotheses yet.";
    }
    return statusOf(selected) === "checking" ? "Checking this now…" : "Not checked yet.";
  });
  protected readonly treeStyle = computed(() =>
    this.narrow() ? "" : cssText({ height: `${this.layout().height}px` }),
  );
  protected readonly panelStyle = computed(() =>
    this.panelHeight() === undefined
      ? ""
      : cssText({ height: `${this.panelHeight() as number}px` }),
  );
  protected readonly resultClass = computed(() =>
    cn("ui-rctc__verdict", !this.selected().result && "ui-rctc__verdict--quiet"),
  );
  protected readonly hasPath = (kid: PlacedNode) => kid.path;

  private observer?: ResizeObserver;

  constructor() {
    afterRenderEffect(() => {
      const element = this.panel()?.nativeElement;
      if (!element) return;
      const height = element.offsetHeight;
      if (height !== this.panelHeight()) this.panelHeight.set(height);
    });
    inject(DestroyRef).onDestroy(() => this.observer?.disconnect());
  }

  ngAfterViewInit(): void {
    const element = this.tree()?.nativeElement;
    if (!element) return;
    const measure = () => this.width.set(element.clientWidth);
    measure();
    if (typeof ResizeObserver === "function") {
      this.observer = new ResizeObserver(measure);
      this.observer.observe(element);
    }
  }

  protected statusOf(cause: Cause): CauseStatus {
    return statusOf(cause);
  }

  protected isRootCause(cause: Cause): boolean {
    return isRootCause(cause);
  }

  protected statusWord(cause: Cause): string {
    return STATUS_WORD[statusOf(cause)];
  }

  protected timed(cause: Cause): boolean {
    const status = statusOf(cause);
    return status !== "open" && status !== "checking" && cause.at !== undefined;
  }

  protected time(cause: Cause): string {
    return this.renderTime()(cause.at ?? 0);
  }

  protected stateClass(cause: Cause): string {
    return cn("ui-rctc__state", statusOf(cause) === "checking" && "ui-rctc__state--live");
  }

  protected cardStatus(node: PlacedNode): CauseStatus | "failed" {
    return node.depth === 0 ? "failed" : statusOf(node.cause);
  }

  protected edgePath(node: PlacedNode): string {
    return edgePath(node, node.parent ?? node);
  }

  protected pathStyle(node: PlacedNode): string {
    return cssText({ "--ui-rctc-step": this.layout().depth - node.depth });
  }

  protected cardStyle(node: PlacedNode): string {
    return this.narrow()
      ? cssText({ "--ui-rctc-depth": node.depth })
      : cssText({
          left: `${node.cx - node.width / 2}px`,
          top: `${node.y}px`,
          width: `${node.width}px`,
        });
  }

  protected gateStyle(node: PlacedNode): string {
    return cssText({
      left: `${node.cx}px`,
      top: `${node.y + CARD_HEIGHT + ROW_GAP * 0.31}px`,
    });
  }

  protected gateTitle(cause: Cause): string {
    return (cause.gate ?? "or") === "and" ? "All of these together" : "Any one of these";
  }

  protected gateText(cause: Cause): string {
    return (cause.gate ?? "or").toUpperCase();
  }

  protected filesTitle(cause: Cause): string {
    return (cause.files ?? []).join("\n");
  }

  protected firstName(cause: Cause): string {
    return fileName(cause.files?.[0]);
  }

  protected labelOf(node: PlacedNode): string {
    const cause = node.cause;
    if (node.depth === 0) {
      return `${cause.title}, failed${this.found() ? ", root cause found" : this.checking() ? ", investigating" : ""}`;
    }
    const said = isRootCause(cause) ? "root cause" : STATUS_WORD[statusOf(cause)].toLowerCase();
    const kids = kidsOf(cause);
    const below =
      kids.length > 0 ? `, ${cause.gate === "and" ? "all" : "any"} of ${kids.length} below` : "";
    return `${cause.title}, ${said}${below}`;
  }

  protected select(cause: Cause): void {
    this.pickedId.update((current) => (current === cause.id ? null : cause.id));
  }

  protected act(action: CauseAction): void {
    this.onAction.emit({ cause: this.selected(), action });
  }

  protected onKeyDown(event: KeyboardEvent): void {
    const node =
      this.layout().nodes.find((entry) => entry.id === this.focusedId()) ?? this.layout().nodes[0];
    if (!node) return;
    const nodes = this.layout().nodes;
    const index = nodes.indexOf(node);
    const siblings = node.siblings.slice().sort((a, b) => a.cx - b.cx);
    const siblingIndex = siblings.indexOf(node);
    const narrow = this.narrow();
    let target: PlacedNode | undefined;
    switch (event.key) {
      case "ArrowDown":
        target = narrow ? nodes[index + 1] : node.kids[0];
        break;
      case "ArrowUp":
        target = narrow ? nodes[index - 1] : node.parent;
        break;
      case "ArrowRight":
        target = narrow ? node.kids[0] : siblings[siblingIndex + 1];
        break;
      case "ArrowLeft":
        target = narrow ? node.parent : siblings[siblingIndex - 1];
        break;
      case "Home":
        target = nodes[0];
        break;
      case "End":
        target = nodes[nodes.length - 1];
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        this.pickedId.update((current) => (current === node.id ? null : node.id));
        return;
      case "Escape":
        if (this.pickedId() !== null) {
          event.preventDefault();
          this.pickedId.set(null);
        }
        return;
      default:
        return;
    }
    if (!target) return;
    event.preventDefault();
    this.focusId.set(target.id);
    const cards = this.tree()?.nativeElement.querySelectorAll<HTMLElement>("[data-id]");
    for (const card of cards ?? []) {
      if (card.getAttribute("data-id") === target.id) card.focus();
    }
  }
}
