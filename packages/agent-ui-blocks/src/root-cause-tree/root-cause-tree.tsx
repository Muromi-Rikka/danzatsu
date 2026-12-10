"use client";

import {
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/root-cause-tree/root-cause-tree.css";
import { Button } from "@danzatsu/agent-ui/button";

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
  icon?: ReactNode;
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

function CauseGlyph({ status }: { status: CauseStatus | "failed" }) {
  if (status === "failed") {
    return (
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="2"
        />
        <path d="M12 9V13" stroke="currentColor" strokeLinecap="round" strokeWidth="2.2" />
        <path d="M12 16.8V17" stroke="currentColor" strokeLinecap="round" strokeWidth="2.6" />
      </svg>
    );
  }
  if (status === "checking") {
    return (
      <svg
        className="ui-rctc__spin"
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
    );
  }
  if (status === "ruled-out") {
    return (
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M18 6L6 18M6 6l12 12"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  if (status === "confirmed") {
    return (
      <svg width="10" height="10" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="7" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="7" stroke="currentColor" strokeWidth="2.4" />
    </svg>
  );
}

function FileIcon() {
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

function Gate({ node, inline }: { node: PlacedNode; inline: boolean }) {
  if (inline) {
    return (
      <span className="ui-rctc__gate ui-rctc__gate--inline">
        {(node.cause.gate ?? "or").toUpperCase()}
      </span>
    );
  }
  return (
    <span
      className="ui-rctc__gate"
      data-path={node.kids.some((kid) => kid.path) ? "" : undefined}
      style={{ left: node.cx, top: node.y + CARD_HEIGHT + ROW_GAP * 0.31 }}
      title={(node.cause.gate ?? "or") === "and" ? "All of these together" : "Any one of these"}
    >
      {(node.cause.gate ?? "or").toUpperCase()}
    </span>
  );
}

export function RootCauseTree({
  failure,
  onAction,
  renderTime = defaultRenderTime,
  title = "Root cause",
  className,
}: RootCauseTreeProps) {
  const treeRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLDivElement>());
  const [width, setWidth] = useState(0);
  const [panelHeight, setPanelHeight] = useState<number>();
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  const layout = useMemo(() => buildLayout(failure, width), [failure, width]);
  const narrow = width > 0 && width < layout.width;

  useLayoutEffect(() => {
    const element = treeRef.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const all = useMemo(() => gather(failure), [failure]);
  const byId = useMemo(() => new Map(all.map((cause) => [cause.id, cause])), [all]);
  const hypotheses = all.filter((cause) => cause.id !== failure.id);
  const selected =
    byId.get(pickedId ?? "") ??
    all.find((cause) => statusOf(cause) === "checking") ??
    hypotheses.find(isRootCause) ??
    failure;
  const focused = byId.get(focusId ?? "")?.id ?? failure.id;

  const ruledOut = hypotheses.filter((cause) => statusOf(cause) === "ruled-out").length;
  const checking = hypotheses.some((cause) => statusOf(cause) === "checking");
  const found = kidsOf(failure).some((cause) => statusOf(cause) === "confirmed");

  const selectedStatus: CauseStatus | "failed" =
    selected.id === failure.id ? "failed" : statusOf(selected);
  const canAct = onAction !== undefined && isRootCause(selected);

  useLayoutEffect(() => {
    const element = panelRef.current;
    if (!element) return;
    const measure = () => setPanelHeight(element.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the panel is remounted per selection
  }, [selected.id]);

  const focusedNode = layout.nodes.find((node) => node.id === focused) ?? layout.nodes[0];

  const focusCard = (id: string) => {
    setFocusId(id);
    cards.current.get(id)?.focus();
  };

  const move = (event: KeyboardEvent<HTMLDivElement>, target: PlacedNode | undefined) => {
    if (!target) return;
    event.preventDefault();
    focusCard(target.id);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const node = focusedNode;
    if (!node) return;
    const index = layout.nodes.indexOf(node);
    const siblings = node.siblings.slice().toSorted((a, b) => a.cx - b.cx);
    const sibling = siblings[siblings.indexOf(node)];
    const siblingIndex = sibling ? siblings.indexOf(sibling) : -1;
    const target = (() => {
      switch (event.key) {
        case "ArrowDown":
          return narrow ? layout.nodes[index + 1] : node.kids[0];
        case "ArrowUp":
          return narrow ? layout.nodes[index - 1] : node.parent;
        case "ArrowRight":
          return narrow ? node.kids[0] : siblings[siblingIndex + 1];
        case "ArrowLeft":
          return narrow ? node.parent : siblings[siblingIndex - 1];
        case "Home":
          return layout.nodes[0];
        case "End":
          return layout.nodes[layout.nodes.length - 1];
        case "Enter":
        case " ":
          event.preventDefault();
          setPickedId((current) => (current === node.id ? null : node.id));
          return undefined;
        case "Escape":
          if (pickedId !== null) {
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

  const select = (cause: Cause) => {
    setPickedId((current) => (current === cause.id ? null : cause.id));
  };

  const quiet =
    selected.id === failure.id
      ? found
        ? ""
        : hypotheses.length > 0
          ? `${tally(hypotheses.length)} to check.`
          : "No hypotheses yet."
      : statusOf(selected) === "checking"
        ? "Checking this now…"
        : "Not checked yet.";

  const labelOf = (node: PlacedNode) => {
    const cause = node.cause;
    const status = statusOf(cause);
    if (node.depth === 0) {
      return `${cause.title}, failed${found ? ", root cause found" : checking ? ", investigating" : ""}`;
    }
    const said = isRootCause(cause) ? "root cause" : STATUS_WORD[status].toLowerCase();
    const kids = kidsOf(cause);
    const below =
      kids.length > 0 ? `, ${cause.gate === "and" ? "all" : "any"} of ${kids.length} below` : "";
    return `${cause.title}, ${said}${below}`;
  };

  const cardStyle = (node: PlacedNode): CSSProperties =>
    narrow
      ? withVars({ "--ui-rctc-depth": node.depth })
      : { left: node.cx - node.width / 2, top: node.y, width: node.width };

  const offset = Math.max(0, ((width || layout.width) - layout.width) / 2);

  return (
    <div className={cn("ui-rctc", className)} data-narrow={narrow ? "" : undefined}>
      <header className="ui-rctc__head">
        <span className="ui-rctc__mark">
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
        <span className="ui-rctc__title" dir="auto">
          {title}
        </span>
        <span
          className="ui-rctc__live"
          data-on={checking ? "" : undefined}
          aria-hidden={!checking || undefined}
        >
          <CauseGlyph status="checking" />
          Investigating
        </span>
        <span className="ui-rctc__sum" aria-live="polite">
          {summarize(hypotheses.length, ruledOut, narrow)}
        </span>
      </header>
      {/* oxlint-disable-next-line jsx-a11y/interactive-supports-focus -- focus lives on the treeitems */}
      <div
        ref={treeRef}
        className="ui-rctc__tree"
        role="tree"
        aria-label={`Why ${failure.title}`}
        style={narrow ? undefined : { height: layout.height }}
        onKeyDown={onKeyDown}
      >
        {narrow ? null : (
          <>
            <svg
              className="ui-rctc__lines"
              width={width || layout.width}
              height={layout.height}
              aria-hidden="true"
            >
              {layout.nodes
                .filter((node) => node.depth > 0)
                .map((node) => (
                  <path
                    key={node.cause.id}
                    className="ui-rctc__line"
                    data-status={statusOf(node.cause)}
                    d={edgePath(node, node.parent ?? node)}
                    transform={`translate(${offset} 0)`}
                  />
                ))}
              {layout.nodes
                .filter((node) => node.depth > 0 && node.path)
                .map((node) => (
                  <path
                    key={`${node.cause.id}:path`}
                    className="ui-rctc__line ui-rctc__line--path"
                    d={edgePath(node, node.parent ?? node)}
                    pathLength={1}
                    transform={`translate(${offset} 0)`}
                    style={withVars({ "--ui-rctc-step": layout.depth - node.depth })}
                  />
                ))}
            </svg>
            {layout.nodes
              .filter((node) => node.kids.length > 0)
              .map((node) => (
                <Gate key={`${node.cause.id}:gate`} node={node} inline={false} />
              ))}
          </>
        )}
        {layout.nodes.map((node) => {
          const cause = node.cause;
          const status = node.depth === 0 ? "failed" : statusOf(cause);
          const kids = kidsOf(cause);
          const dim = pickedId !== null && pickedId !== cause.id;
          return (
            // oxlint-disable-next-line jsx-a11y/click-events-have-key-events -- the tree handles keys once
            <div
              key={cause.id}
              ref={(element) => {
                if (element) cards.current.set(cause.id, element);
                else cards.current.delete(cause.id);
              }}
              role="treeitem"
              aria-level={node.depth + 1}
              aria-setsize={node.siblings.length}
              aria-posinset={node.index + 1}
              aria-selected={selected.id === cause.id}
              aria-label={labelOf(node)}
              tabIndex={focused === cause.id ? 0 : -1}
              data-id={cause.id}
              data-status={status}
              data-root={node.depth === 0 ? "" : undefined}
              data-path={node.path ? "" : undefined}
              data-dim={dim ? "" : undefined}
              className="ui-rctc__card"
              style={cardStyle(node)}
              onFocus={() => setFocusId(cause.id)}
              onClick={() => select(cause)}
            >
              <span className="ui-rctc__card-top">
                {cause.icon ? <span className="ui-rctc__tile">{cause.icon}</span> : null}
                <span className="ui-rctc__name" dir="auto" title={cause.title}>
                  {cause.title}
                </span>
                {narrow && kids.length > 0 ? <Gate node={node} inline /> : null}
              </span>
              <span className="ui-rctc__files">
                {(cause.files ?? []).length > 0 ? (
                  <span className="ui-rctc__file" title={(cause.files ?? []).join("\n")}>
                    <FileIcon />
                    <span className="ui-rctc__file-name">{fileName(cause.files?.[0])}</span>
                  </span>
                ) : null}
                {(cause.files ?? []).length > 1 ? (
                  <span className="ui-rctc__file-more">{`+${(cause.files ?? []).length - 1}`}</span>
                ) : null}
              </span>
              <span className="ui-rctc__meta">
                <span className="ui-rctc__glyph">
                  <CauseGlyph status={status} />
                </span>
                {node.depth === 0 ? (
                  <>
                    <span className="ui-rctc__badge" data-kind="failed">
                      Failed
                    </span>
                    <span className="ui-rctc__detail" dir="auto">
                      {cause.detail}
                    </span>
                    {found ? (
                      <span className="ui-rctc__badge" data-kind="found">
                        Cause found
                      </span>
                    ) : checking ? (
                      <span className="ui-rctc__state ui-rctc__state--live">Investigating</span>
                    ) : null}
                  </>
                ) : isRootCause(cause) ? (
                  <span className="ui-rctc__badge" data-kind="root">
                    Root cause
                  </span>
                ) : (
                  <span
                    className={cn(
                      "ui-rctc__state",
                      statusOf(cause) === "checking" && "ui-rctc__state--live",
                    )}
                    data-status={statusOf(cause)}
                  >
                    {STATUS_WORD[statusOf(cause)]}
                    {statusOf(cause) !== "open" &&
                    statusOf(cause) !== "checking" &&
                    cause.at !== undefined
                      ? ` · ${renderTime(cause.at)}`
                      : null}
                  </span>
                )}
              </span>
            </div>
          );
        })}
      </div>
      <section
        key={selected.id}
        className="ui-rctc__panel"
        aria-label="Evidence"
        aria-live="polite"
        data-status={selectedStatus}
        style={panelHeight === undefined ? undefined : { height: panelHeight }}
      >
        <div ref={panelRef} className="ui-rctc__panel-in">
          <div className="ui-rctc__panel-head">
            {selected.icon ? (
              <span className="ui-rctc__tile">{selected.icon}</span>
            ) : (
              <span className="ui-rctc__glyph">
                <CauseGlyph status={selectedStatus} />
              </span>
            )}
            <span className="ui-rctc__panel-name" dir="auto">
              {selected.title}
            </span>
            {selected.id !== failure.id ? (
              <span className="ui-rctc__panel-meta">
                {isRootCause(selected) ? "Root cause" : STATUS_WORD[statusOf(selected)]}
                {statusOf(selected) !== "open" &&
                statusOf(selected) !== "checking" &&
                selected.at !== undefined
                  ? ` · ${renderTime(selected.at)}`
                  : null}
              </span>
            ) : null}
          </div>
          <p className={cn("ui-rctc__verdict", !selected.result && "ui-rctc__verdict--quiet")}>
            {selected.result || quiet}
          </p>
          {selected.files?.length ? (
            <ul className="ui-rctc__panel-files" aria-label="Files">
              {selected.files.map((file, index) => (
                // oxlint-disable-next-line react/no-array-index-key -- duplicate paths need the position
                <li key={`${index}:${file}`} className="ui-rctc__file" title={file}>
                  <FileIcon />
                  <span className="ui-rctc__file-name" dir="auto">
                    {file}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {selected.evidence ? (
            <div className="ui-rctc__evidence">
              <span className="ui-rctc__label">
                {selected.evidence.kind}
                {selected.evidence.source ? (
                  <span className="ui-rctc__source">{selected.evidence.source}</span>
                ) : null}
              </span>
              <pre className="ui-rctc__code" tabIndex={0} aria-label={selected.evidence.kind}>
                {selected.evidence.content}
              </pre>
            </div>
          ) : null}
          {canAct ? (
            <div className="ui-rctc__actions">
              <Button
                unstyled
                type="button"
                className="ui-rctc__btn"
                onClick={() => onAction?.(selected, "retry")}
              >
                Retry from here
              </Button>
              <Button
                unstyled
                type="button"
                className="ui-rctc__btn ui-rctc__btn--primary"
                onClick={() => onAction?.(selected, "fix")}
              >
                Fix it
              </Button>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
