/* oxlint-disable jsx-a11y/interactive-supports-focus jsx-a11y/click-events-have-key-events */

import { For, Show, createEffect, createMemo, createSignal, onSettled, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/root-cause-tree/root-cause-tree.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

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
  icon?: JSX.Element;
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

const NO_EVIDENCE: CauseEvidence = { kind: "", content: "" };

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

  const widest = depthWidths.length > 1 ? Math.max(...depthWidths.slice(1)) : 0;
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

function CauseGlyph(props: { status: CauseStatus | "failed" }): JSX.Element {
  if (props.status === "failed") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="2"
        />
        <path d="M12 9V13" stroke="currentColor" stroke-linecap="round" stroke-width="2.2" />
        <path d="M12 16.8V17" stroke="currentColor" stroke-linecap="round" stroke-width="2.6" />
      </svg>
    );
  }
  if (props.status === "checking") {
    return (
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
          stroke-opacity="0.25"
          stroke-width="3"
        />
        <path
          d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-width="3"
        />
      </svg>
    );
  }
  if (props.status === "ruled-out") {
    return (
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M18 6L6 18M6 6l12 12"
          stroke="currentColor"
          stroke-width="2.6"
          stroke-linecap="round"
        />
      </svg>
    );
  }
  if (props.status === "confirmed") {
    return (
      <svg width="10" height="10" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="7" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="7" stroke="currentColor" stroke-width="2.4" />
    </svg>
  );
}

function FileIcon(): JSX.Element {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M2.4 1.9c0-.55.45-1 1-1h3.4l2.8 2.8v6.4c0 .55-.45 1-1 1H3.4c-.55 0-1-.45-1-1Z"
        fill="currentColor"
        opacity="0.45"
      />
      <path d="M6.8.9v1.9c0 .5.4.9.9.9h1.9Z" fill="currentColor" />
    </svg>
  );
}

/** A cause icon may be a slot; realize it once so ticks don't clone a fresh svg. */
function TileIcon(props: { icon: JSX.Element }): JSX.Element {
  const node = untrack(() => {
    const value = props.icon as unknown;
    return typeof value === "function" ? (value as () => JSX.Element)() : (value as JSX.Element);
  });
  return <span class="ui-rctc__tile">{node}</span>;
}

function Gate(props: { node: PlacedNode; inline: boolean }): JSX.Element {
  if (props.inline) {
    return (
      <span class="ui-rctc__gate ui-rctc__gate--inline">
        {(props.node.cause.gate ?? "or").toUpperCase()}
      </span>
    );
  }
  return (
    <span
      class="ui-rctc__gate"
      data-path={props.node.kids.some((kid) => kid.path) ? "" : undefined}
      style={{
        left: `${props.node.cx}px`,
        top: `${props.node.y + CARD_HEIGHT + ROW_GAP * 0.31}px`,
      }}
      title={
        (props.node.cause.gate ?? "or") === "and" ? "All of these together" : "Any one of these"
      }
    >
      {(props.node.cause.gate ?? "or").toUpperCase()}
    </span>
  );
}

export function RootCauseTree(props: RootCauseTreeProps): JSX.Element {
  let treeRef: HTMLDivElement | undefined;
  let panelRef: HTMLDivElement | undefined;
  const cards = new Map<string, HTMLDivElement>();
  const [width, setWidth] = createSignal(0);
  const [panelHeight, setPanelHeight] = createSignal<number>();
  const [pickedId, setPickedId] = createSignal<string | null>(null);
  const [focusId, setFocusId] = createSignal<string | null>(untrack(() => props.failure.id));

  const title = (): string => (props.title === undefined ? "Root cause" : props.title);

  const layout = createMemo(() => buildLayout(props.failure, width()));
  const narrow = (): boolean => width() > 0 && width() < layout().width;

  const all = createMemo(() => gather(props.failure));
  const byId = createMemo(() => new Map(all().map((cause) => [cause.id, cause])));
  const hypotheses = createMemo(() => all().filter((cause) => cause.id !== props.failure.id));
  const selected = createMemo(
    () =>
      byId().get(pickedId() ?? "") ??
      all().find((cause) => statusOf(cause) === "checking") ??
      hypotheses().find(isRootCause) ??
      props.failure,
  );
  // The panel remounts only when the selection changes id, like the React key;
  // a fresh `failure` object each tick must not rebuild the panel subtree.
  const selectedId = createMemo(() => selected().id);
  // Inner panel expressions can outlive the selection they read; a total
  // evidence accessor keeps a late read from throwing while it is disposed.
  const panelEvidence = createMemo<CauseEvidence>(() => selected().evidence ?? NO_EVIDENCE);
  const focused = (): string => byId().get(focusId() ?? "")?.id ?? props.failure.id;

  const ruledOut = createMemo(
    () => hypotheses().filter((cause) => statusOf(cause) === "ruled-out").length,
  );
  const checking = createMemo(() => hypotheses().some((cause) => statusOf(cause) === "checking"));
  const found = createMemo(() =>
    kidsOf(props.failure).some((cause) => statusOf(cause) === "confirmed"),
  );

  const canAct = (cause: Cause): boolean => props.onAction !== undefined && isRootCause(cause);

  onSettled(() => {
    const element = treeRef;
    if (!element) return undefined;
    const measure = () => setWidth(element.clientWidth);
    measure();
    if (typeof ResizeObserver !== "function") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  });

  createEffect(
    () => [selected().id] as const,
    () => {
      const element = panelRef;
      if (!element) return undefined;
      const measure = () => setPanelHeight(element.offsetHeight);
      measure();
      if (typeof ResizeObserver !== "function") return undefined;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    },
  );

  const focusedNode = (): PlacedNode | undefined =>
    layout().nodes.find((node) => node.id === focused()) ?? layout().nodes[0];

  function focusCard(id: string): void {
    setFocusId(id);
    cards.get(id)?.focus();
  }

  function move(
    event: KeyboardEvent & { currentTarget: HTMLDivElement },
    target: PlacedNode | undefined,
  ): void {
    if (!target) return;
    event.preventDefault();
    focusCard(target.id);
  }

  const onKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    const node = focusedNode();
    if (!node) return;
    const nodes = layout().nodes;
    const index = nodes.indexOf(node);
    const siblings = node.siblings.slice().toSorted((a, b) => a.cx - b.cx);
    const sibling = siblings[siblings.indexOf(node)];
    const siblingIndex = sibling ? siblings.indexOf(sibling) : -1;
    const target = (() => {
      switch (event.key) {
        case "ArrowDown":
          return narrow() ? nodes[index + 1] : node.kids[0];
        case "ArrowUp":
          return narrow() ? nodes[index - 1] : node.parent;
        case "ArrowRight":
          return narrow() ? node.kids[0] : siblings[siblingIndex + 1];
        case "ArrowLeft":
          return narrow() ? node.parent : siblings[siblingIndex - 1];
        case "Home":
          return nodes[0];
        case "End":
          return nodes[nodes.length - 1];
        case "Enter":
        case " ":
          event.preventDefault();
          setPickedId((current) => (current === node.id ? null : node.id));
          return undefined;
        case "Escape":
          if (pickedId() !== null) {
            event.preventDefault();
            setPickedId(null);
          }
          return undefined;
        default:
          return undefined;
      }
    })();
    move(event, target);
  };

  const select = (cause: Cause): void => {
    setPickedId((current) => (current === cause.id ? null : cause.id));
  };

  const quiet = (cause: Cause): string =>
    cause.id === props.failure.id
      ? found()
        ? ""
        : hypotheses().length > 0
          ? `${tally(hypotheses().length)} to check.`
          : "No hypotheses yet."
      : statusOf(cause) === "checking"
        ? "Checking this now…"
        : "Not checked yet.";

  const renderTime = (ms: number): string =>
    props.renderTime === undefined ? defaultRenderTime(ms) : props.renderTime(ms);

  const labelOf = (node: PlacedNode): string => {
    const cause = node.cause;
    const status = statusOf(cause);
    if (node.depth === 0) {
      return `${cause.title}, failed${found() ? ", root cause found" : checking() ? ", investigating" : ""}`;
    }
    const said = isRootCause(cause) ? "root cause" : STATUS_WORD[status].toLowerCase();
    const kids = kidsOf(cause);
    const below =
      kids.length > 0 ? `, ${cause.gate === "and" ? "all" : "any"} of ${kids.length} below` : "";
    return `${cause.title}, ${said}${below}`;
  };

  const cardStyle = (node: PlacedNode): JSX.CSSProperties =>
    narrow()
      ? withVars({ "--ui-rctc-depth": node.depth })
      : {
          left: `${node.cx - node.width / 2}px`,
          top: `${node.y}px`,
          width: `${node.width}px`,
        };

  const offset = (): number => Math.max(0, ((width() || layout().width) - layout().width) / 2);

  return (
    <div class={cn("ui-rctc", props.className)} data-narrow={narrow() ? "" : undefined}>
      <header class="ui-rctc__head">
        <span class="ui-rctc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M8 5.2v2.3M4 10.5V8.6h8v1.9"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              opacity="0.45"
            />
            <rect x="5.4" y="1.6" width="5.2" height="3.6" rx="1.2" fill="currentColor" />
            <circle cx="4" cy="12.4" r="1.9" fill="currentColor" />
            <circle cx="12" cy="12.4" r="1.9" fill="currentColor" />
          </svg>
        </span>
        <span class="ui-rctc__title" dir="auto">
          {title()}
        </span>
        <span
          class="ui-rctc__live"
          data-on={checking() ? "" : undefined}
          aria-hidden={checking() ? undefined : "true"}
        >
          <CauseGlyph status="checking" />
          Investigating
        </span>
        <span class="ui-rctc__sum" aria-live="polite">
          {summarize(hypotheses().length, ruledOut(), narrow())}
        </span>
      </header>
      <div
        ref={(element) => {
          treeRef = element;
        }}
        class="ui-rctc__tree"
        role="tree"
        aria-label={`Why ${props.failure.title}`}
        style={narrow() ? undefined : { height: `${layout().height}px` }}
        onKeyDown={onKeyDown}
      >
        <Show when={!narrow()}>
          <svg
            class="ui-rctc__lines"
            width={width() || layout().width}
            height={layout().height}
            aria-hidden="true"
          >
            <For each={layout().nodes.filter((node) => node.depth > 0)} keyed={(node) => node.id}>
              {(node) => (
                <path
                  class="ui-rctc__line"
                  data-status={statusOf(node().cause)}
                  d={edgePath(node(), node().parent ?? node())}
                  transform={`translate(${offset()} 0)`}
                />
              )}
            </For>
            <For
              each={layout().nodes.filter((node) => node.depth > 0 && node.path)}
              keyed={(node) => `${node.id}:path`}
            >
              {(node) => (
                <path
                  class="ui-rctc__line ui-rctc__line--path"
                  d={edgePath(node(), node().parent ?? node())}
                  pathLength={1}
                  transform={`translate(${offset()} 0)`}
                  style={withVars({ "--ui-rctc-step": layout().depth - node().depth })}
                />
              )}
            </For>
          </svg>
          <For
            each={layout().nodes.filter((node) => node.kids.length > 0)}
            keyed={(node) => `${node.id}:gate`}
          >
            {(node) => <Gate node={node()} inline={false} />}
          </For>
        </Show>
        <For each={layout().nodes} keyed={(node) => node.cause.id}>
          {(node) => (
            <div
              ref={(element) => {
                if (element) cards.set(node().cause.id, element);
                else cards.delete(node().cause.id);
              }}
              role="treeitem"
              aria-level={node().depth + 1}
              aria-setsize={node().siblings.length}
              aria-posinset={node().index + 1}
              aria-selected={selected().id === node().cause.id ? "true" : "false"}
              aria-label={labelOf(node())}
              tabindex={focused() === node().cause.id ? 0 : -1}
              data-id={node().cause.id}
              data-status={node().depth === 0 ? "failed" : statusOf(node().cause)}
              data-root={node().depth === 0 ? "" : undefined}
              data-path={node().path ? "" : undefined}
              data-dim={pickedId() !== null && pickedId() !== node().cause.id ? "" : undefined}
              class="ui-rctc__card"
              style={cardStyle(node())}
              onFocusIn={() => setFocusId(node().cause.id)}
              onClick={() => select(node().cause)}
            >
              <span class="ui-rctc__card-top">
                <Show when={node().cause.icon}>{(icon) => <TileIcon icon={icon()} />}</Show>
                <span class="ui-rctc__name" dir="auto" title={node().cause.title}>
                  {node().cause.title}
                </span>
                {narrow() && node().kids.length > 0 ? <Gate node={node()} inline /> : null}
              </span>
              <span class="ui-rctc__files">
                {(node().cause.files ?? []).length > 0 ? (
                  <span class="ui-rctc__file" title={(node().cause.files ?? []).join("\n")}>
                    <FileIcon />
                    <span class="ui-rctc__file-name">{fileName(node().cause.files?.[0])}</span>
                  </span>
                ) : null}
                {(node().cause.files ?? []).length > 1 ? (
                  <span class="ui-rctc__file-more">{`+${(node().cause.files ?? []).length - 1}`}</span>
                ) : null}
              </span>
              <span class="ui-rctc__meta">
                <span class="ui-rctc__glyph">
                  <CauseGlyph status={node().depth === 0 ? "failed" : statusOf(node().cause)} />
                </span>
                {node().depth === 0 ? (
                  <>
                    <span class="ui-rctc__badge" data-kind="failed">
                      Failed
                    </span>
                    <span class="ui-rctc__detail" dir="auto">
                      {node().cause.detail}
                    </span>
                    {found() ? (
                      <span class="ui-rctc__badge" data-kind="found">
                        Cause found
                      </span>
                    ) : checking() ? (
                      <span class="ui-rctc__state ui-rctc__state--live">Investigating</span>
                    ) : null}
                  </>
                ) : isRootCause(node().cause) ? (
                  <span class="ui-rctc__badge" data-kind="root">
                    Root cause
                  </span>
                ) : (
                  <span
                    class={cn(
                      "ui-rctc__state",
                      statusOf(node().cause) === "checking" && "ui-rctc__state--live",
                    )}
                    data-status={statusOf(node().cause)}
                  >
                    {STATUS_WORD[statusOf(node().cause)]}
                    {statusOf(node().cause) !== "open" &&
                    statusOf(node().cause) !== "checking" &&
                    node().cause.at !== undefined
                      ? ` · ${renderTime(node().cause.at!)}`
                      : null}
                  </span>
                )}
              </span>
            </div>
          )}
        </For>
      </div>
      <Show when={selectedId()} keyed>
        <section
          class="ui-rctc__panel"
          aria-label="Evidence"
          aria-live="polite"
          data-status={selected().id === props.failure.id ? "failed" : statusOf(selected())}
          style={panelHeight() === undefined ? undefined : { height: `${panelHeight()}px` }}
        >
          <div
            ref={(element) => {
              panelRef = element;
            }}
            class="ui-rctc__panel-in"
          >
            <div class="ui-rctc__panel-head">
              {selected().icon ? (
                <TileIcon icon={selected().icon!} />
              ) : (
                <span class="ui-rctc__glyph">
                  <CauseGlyph
                    status={selected().id === props.failure.id ? "failed" : statusOf(selected())}
                  />
                </span>
              )}
              <span class="ui-rctc__panel-name" dir="auto">
                {selected().title}
              </span>
              {selected().id !== props.failure.id ? (
                <span class="ui-rctc__panel-meta">
                  {isRootCause(selected()) ? "Root cause" : STATUS_WORD[statusOf(selected())]}
                  {statusOf(selected()) !== "open" &&
                  statusOf(selected()) !== "checking" &&
                  selected().at !== undefined
                    ? ` · ${renderTime(selected().at!)}`
                    : null}
                </span>
              ) : null}
            </div>
            <p class={cn("ui-rctc__verdict", !selected().result && "ui-rctc__verdict--quiet")}>
              {selected().result || quiet(selected())}
            </p>
            {selected().files?.length ? (
              <ul class="ui-rctc__panel-files" aria-label="Files">
                <For each={selected().files}>
                  {(file) => (
                    <li class="ui-rctc__file" title={file}>
                      <FileIcon />
                      <span class="ui-rctc__file-name" dir="auto">
                        {file}
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            ) : null}
            {selected().evidence ? (
              <div class="ui-rctc__evidence">
                <span class="ui-rctc__label">
                  {panelEvidence().kind}
                  {panelEvidence().source ? (
                    <span class="ui-rctc__source">{panelEvidence().source}</span>
                  ) : null}
                </span>
                <pre class="ui-rctc__code" tabindex={0} aria-label={panelEvidence().kind}>
                  {panelEvidence().content}
                </pre>
              </div>
            ) : null}
            {canAct(selected()) ? (
              <div class="ui-rctc__actions">
                <Button
                  unstyled
                  type="button"
                  class="ui-rctc__btn"
                  onClick={() => props.onAction?.(selected(), "retry")}
                >
                  Retry from here
                </Button>
                <Button
                  unstyled
                  type="button"
                  class="ui-rctc__btn ui-rctc__btn--primary"
                  onClick={() => props.onAction?.(selected(), "fix")}
                >
                  Fix it
                </Button>
              </div>
            ) : null}
          </div>
        </section>
      </Show>
    </div>
  );
}
