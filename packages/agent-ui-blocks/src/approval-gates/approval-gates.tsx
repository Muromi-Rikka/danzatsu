"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { GateMark } from "./approval-gates-icons";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/approval-gates/approval-gates.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Textarea } from "@danzatsu/agent-ui/textarea";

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

const plural = (value: number, singular: string) =>
  `${value.toLocaleString("en-US")} ${value === 1 ? singular : `${singular}s`}`;

const avatarSrc = (url: string) => (/^(https?:|data:|\/)/.test(url) ? url : undefined);

const Chevron = ({ open }: { open: boolean }) => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      data-open={open ? "" : undefined}
    ></path>
  </svg>
);

const LockIcon = ({ size = 11 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4.27 18.84C4.49 20.52 5.88 21.82 7.56 21.9C8.98 21.97 10.42 22 12 22C13.58 22 15.02 21.97 16.44 21.9C18.12 21.82 19.51 20.52 19.73 18.84C19.88 17.75 20 16.64 20 15.5C20 14.36 19.88 13.25 19.73 12.16C19.51 10.49 18.12 9.18 16.44 9.1C15.02 9.03 13.58 9 12 9C10.42 9 8.98 9.03 7.56 9.1C5.88 9.18 4.49 10.49 4.27 12.16C4.12 13.25 4 14.36 4 15.5C4 16.64 4.12 17.75 4.27 18.84Z"
      stroke="currentColor"
      strokeWidth="2"
    ></path>
    <path
      d="M7.5 9V6.5C7.5 4.01 9.51 2 12 2C14.49 2 16.5 4.01 16.5 6.5V9"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
    ></path>
  </svg>
);

const CheckIcon = ({ size = 10 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5 14.5C5 14.5 6.5 14.5 8.5 18C8.5 18 14.06 8.83 19 7"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3"
    ></path>
  </svg>
);

const CrossIcon = ({ size = 10 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M7 7L17 17M17 7L7 17"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="3"
    ></path>
  </svg>
);

export function ApprovalGates({
  gates,
  task,
  live = false,
  onDecide,
  title = "Approvals",
  className,
}: ApprovalGatesProps) {
  const [decided, setDecided] = useState<Record<string, LocalDecision>>({});
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [leaving, setLeaving] = useState<{
    gate: ApprovalGate;
    decision: ApprovalDecisionKind;
  } | null>(null);
  const [fresh, setFresh] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [frontH, setFrontH] = useState(0);
  const [floor, setFloor] = useState(0);
  const rid = useId();
  const approveRef = useRef<HTMLButtonElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const stackRef = useRef<HTMLDivElement>(null);
  const [cardEl, setCardEl] = useState<HTMLElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const wantFocus = useRef(false);
  const wantEdit = useRef(false);
  const previousTop = useRef<ApprovalGate | undefined>(undefined);
  const heights = useRef(new Map<string, number>());
  const known = useRef<Set<string> | null>(null);

  const resolved = useMemo(
    () =>
      gates.map((gate) => {
        const local = decided[gate.id];
        if (!local || gate.status !== "open") return gate;
        return {
          ...gate,
          status: local.status,
          note: local.note ?? gate.note,
          at: "just now",
        };
      }),
    [gates, decided],
  );
  const open = resolved.filter((gate) => gate.status === "open");
  const done = resolved
    .filter((gate) => gate.status !== "open")
    .map((gate, at) => {
      const local = decided[gate.id];
      return { gate, rank: local ? 10_000 + local.order : at };
    })
    .toSorted((a, b) => b.rank - a.rank)
    .map((entry) => entry.gate);
  const stoppedBy = done.find((gate) => gate.status === "rejected");
  const state: GateState = stoppedBy
    ? "stopped"
    : open.length > 0
      ? "waiting"
      : live
        ? "running"
        : "done";
  const top = open.find((gate) => gate.id === selectedId) ?? open[0];
  const index = top ? open.indexOf(top) : -1;
  const queue = top ? [...open.slice(index), ...open.slice(0, index)] : [];
  const behind = queue.slice(1, 3);
  const holds = open.reduce((total, gate) => total + (gate.holds?.length ?? 0), 0);

  useEffect(() => {
    if (!top) {
      heights.current.clear();
      return;
    }
    const el = cardEl;
    if (!el) return;
    const measure = () => {
      if (!top) return;
      // offsetHeight is the layout box: the card animates in with a scale transform,
      // which getBoundingClientRect would report smaller than the settled card.
      const height = el.offsetHeight;
      heights.current.set(top.id, height);
      const tallest = Math.max(...heights.current.values());
      setFrontH(height);
      setFloor(tallest);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [top, cardEl, heights]);

  useEffect(() => {
    const ids = resolved.map((gate) => gate.id);
    if (known.current === null) {
      known.current = new Set(ids);
      return;
    }
    const added = open.filter((gate) => !known.current?.has(gate.id)).map((gate) => gate.id);
    known.current = new Set(ids);
    if (added.length === 0) return;
    setFresh(added);
    const timer = window.setTimeout(() => setFresh([]), 620);
    return () => window.clearTimeout(timer);
  }, [resolved, open, known]);

  useEffect(() => {
    if (!editing) return;
    inputRef.current?.focus();
  }, [editing]);

  useLayoutEffect(() => {
    const previous = previousTop.current;
    previousTop.current = top;
    if (!previous || previous.id === top?.id || decided[previous.id]) return;
    const current = resolved.find((gate) => gate.id === previous.id);
    if (current && current.status !== "open") {
      setLeaving({ gate: previous, decision: current.status });
    }
  }, [top, resolved, decided]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setLeaving(null), 360);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  const decide = (gate: ApprovalGate, decision: ApprovalDecisionKind, value?: string) => {
    const note =
      decision === "edited" && value !== undefined
        ? gate.kind === "file"
          ? `Asked for: ${value}`
          : `Changed to: ${value}`
        : undefined;
    setDecided((previous) => ({
      ...previous,
      [gate.id]: { status: decision, note, order: Object.keys(previous).length },
    }));
    setLeaving({ gate, decision });
    setEditing(false);
    setSelectedId(null);
    onDecide?.(gate.id, decision, value);
    const left = open.length - 1;
    setMessage(
      `${STATUS_WORD[decision]}: ${gate.action}. ${
        left > 0 ? `${plural(left, "request")} left` : "Nothing waits any more"
      }`,
    );
    wantFocus.current = true;
  };

  const move = (step: number) => {
    if (open.length < 2) return;
    const at = top ? open.indexOf(top) : 0;
    const next = open[(at + step + open.length) % open.length];
    if (!next) return;
    const hadFocus = stackRef.current?.contains(document.activeElement) ?? false;
    setSelectedId(next.id);
    setEditing(false);
    if (hadFocus) wantFocus.current = true;
  };

  const keys = (event: KeyboardEvent<HTMLElement>) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("textarea")) return;
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if (open.length < 2) return;
    event.preventDefault();
    move(event.key === "ArrowRight" ? 1 : -1);
  };

  const stackStyle = withVars({
    "--ui-gatec-front-h": `${Math.round(frontH)}px`,
    "--ui-gatec-floor": `${Math.round(floor)}px`,
  });

  const renderDiff = (gate: ApprovalGate, full: boolean) => {
    if (!gate.diff || gate.diff.length === 0) return null;
    return (
      <div className="ui-gatec__section">
        <span className="ui-gatec__label">{INPUT_LABEL[gate.kind]}</span>
        <div
          className="ui-gatec__diff"
          tabIndex={0}
          aria-label={INPUT_LABEL[gate.kind]}
          data-full={full ? "" : undefined}
        >
          {gate.diff.map((file) => (
            <div className="ui-gatec__file" key={file.file}>
              <span className="ui-gatec__file-name" dir="auto" title={file.file}>
                {file.file}
              </span>
              <pre>
                {file.lines.map((line, index2) => {
                  // Diff lines are positional: their order is their identity.
                  const lineKey = `${line.type}-${index2}`;
                  return (
                    <span
                      className="ui-gatec__dl"
                      data-type={line.type === "same" ? "ctx" : line.type}
                      key={lineKey}
                    >
                      <span aria-hidden="true">
                        {line.type === "add" ? "+" : line.type === "del" ? "−" : ""}
                      </span>
                      {line.type === "same" ? null : (
                        <span className="ui-gatec__sr">
                          {line.type === "add" ? "Added:" : "Removed:"}
                        </span>
                      )}
                      {line.text}
                    </span>
                  );
                })}
              </pre>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderInput = (gate: ApprovalGate, full: boolean) => {
    if (!gate.input) return null;
    return (
      <div className="ui-gatec__section">
        <span className="ui-gatec__label">{INPUT_LABEL[gate.kind]}</span>
        <pre
          className="ui-gatec__data"
          data-mono=""
          data-full={full ? "" : undefined}
          dir="auto"
          tabIndex={0}
          aria-label={INPUT_LABEL[gate.kind]}
        >
          {gate.input}
        </pre>
      </div>
    );
  };

  const renderCard = (
    gate: ApprovalGate,
    options: {
      ref?: (element: HTMLElement | null) => void;
      full: boolean;
      draft: string;
      editing: boolean;
    },
  ) => {
    const isEditing = options.editing;
    const avatarUrl = gate.avatar ? avatarSrc(gate.avatar) : undefined;
    return (
      <section
        className="ui-gatec__card"
        aria-label={`${gate.action} – ${STATUS_PHRASE[gate.status]}`}
        data-fresh={fresh.includes(gate.id) ? "" : undefined}
        ref={options.ref}
      >
        <div className="ui-gatec__card-top">
          <span className="ui-gatec__avatar" data-logo={gate.logo ? "" : undefined}>
            {gate.logo ? (
              <GateMark name={gate.logo} />
            ) : avatarUrl ? (
              <img src={avatarUrl} alt="" width={20} height={20} />
            ) : (
              gate.agent.slice(0, 1)
            )}
          </span>
          <span className="ui-gatec__card-who" dir="auto">
            <span className="ui-gatec__card-agent">{gate.agent}</span>
            {` · ${KIND_WORD[gate.kind]}`}
            {gate.at ? ` · ${gate.at}` : ""}
          </span>
          <span className="ui-gatec__badge" data-status={gate.status}>
            <LockIcon size={11} />
            Blocking
          </span>
        </div>
        <div className="ui-gatec__card-body">
          <h3 className="ui-gatec__card-action" dir="auto">
            {gate.action}
          </h3>
          <p className="ui-gatec__card-why" dir="auto">
            {gate.reason}
          </p>
          {isEditing ? (
            <div className="ui-gatec__section">
              <span className="ui-gatec__label">
                {gate.kind === "file" ? "What should change?" : INPUT_LABEL[gate.kind]}
              </span>
              <Textarea
                unstyled
                className="ui-gatec__edit"
                data-mono={gate.kind === "tool" ? "" : undefined}
                ref={inputRef}
                aria-label={
                  gate.kind === "file"
                    ? "What should change"
                    : `Edit ${INPUT_LABEL[gate.kind].toLowerCase()}`
                }
                placeholder={
                  gate.kind === "file"
                    ? "e.g. Keep the old price for existing customers"
                    : undefined
                }
                spellCheck={gate.kind !== "tool"}
                value={options.draft}
                onValueChange={(next) => setDraft(next)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.stopPropagation();
                    setEditing(false);
                    wantEdit.current = true;
                    return;
                  }
                  if (
                    event.key === "Enter" &&
                    (event.metaKey || event.ctrlKey) &&
                    options.draft.trim().length > 0
                  ) {
                    event.preventDefault();
                    decide(gate, "edited", options.draft);
                  }
                }}
                rows={
                  gate.kind === "file"
                    ? 3
                    : Math.min(9, Math.max(3, options.draft.split("\n").length + 1))
                }
              ></Textarea>
            </div>
          ) : gate.diff && gate.diff.length > 0 ? (
            renderDiff(gate, options.full)
          ) : (
            renderInput(gate, options.full)
          )}
          {gate.context?.length || gate.files?.length ? (
            <div className="ui-gatec__extra">
              <Button
                unstyled
                type="button"
                className="ui-gatec__more"
                aria-expanded={options.full}
                aria-controls={`${rid}-${gate.id}-more`}
                onClick={() =>
                  setExpanded((previous) => ({ ...previous, [gate.id]: !options.full }))
                }
              >
                {options.full ? "Less context" : "Full context"}
                <span className="ui-gatec__more-chev" data-open={options.full ? "" : undefined}>
                  <Chevron open={options.full} />
                </span>
              </Button>
              <div
                className="ui-gatec__fold"
                id={`${rid}-${gate.id}-more`}
                data-open={options.full ? "" : undefined}
                inert={!options.full}
              >
                <div className="ui-gatec__fold-in">
                  {gate.context && gate.context.length > 0 ? (
                    <div className="ui-gatec__section">
                      <span className="ui-gatec__label">Before this</span>
                      <ol className="ui-gatec__context" tabIndex={0} aria-label="Steps before this">
                        {gate.context.map((step) => (
                          <li dir="auto" key={step}>
                            {step}
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                  {gate.files && gate.files.length > 0 ? (
                    <div className="ui-gatec__section">
                      <span className="ui-gatec__label">Touches</span>
                      <ul className="ui-gatec__files">
                        {gate.files.map((file) => (
                          <li dir="auto" title={file} key={file}>
                            {file}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </div>
        <div className="ui-gatec__actions">
          {isEditing ? (
            <>
              <Button
                unstyled
                type="button"
                className="ui-gatec__btn"
                data-quiet=""
                onClick={() => {
                  setEditing(false);
                  wantEdit.current = true;
                }}
              >
                Cancel
              </Button>
              <Button
                unstyled
                type="button"
                className="ui-gatec__btn"
                data-primary=""
                disabled={options.draft.trim().length === 0}
                onClick={() => decide(gate, "edited", options.draft)}
              >
                Approve with changes
              </Button>
            </>
          ) : (
            <>
              <Button
                unstyled
                type="button"
                className="ui-gatec__btn"
                data-quiet=""
                data-edit=""
                ref={(element) => {
                  editRef.current = element;
                  if (element && wantEdit.current) {
                    wantEdit.current = false;
                    element.focus();
                  }
                }}
                onClick={() => {
                  setDraft(gate.kind === "file" ? "" : (gate.input ?? ""));
                  setEditing(true);
                }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M14.07 3.89C14.82 3.08 15.19 2.67 15.59 2.44C16.54 1.87 17.72 1.85 18.69 2.39C19.09 2.62 19.48 3.01 20.25 3.79C21.01 4.58 21.4 4.97 21.62 5.38C22.14 6.37 22.13 7.57 21.57 8.55C21.34 8.96 20.94 9.34 20.15 10.1L10.75 19.15C9.25 20.6 8.5 21.32 7.57 21.68C6.63 22.05 5.6 22.02 3.55 21.97L3.27 21.96C2.64 21.94 2.33 21.94 2.14 21.73C1.96 21.52 1.99 21.2 2.04 20.57L2.06 20.22C2.2 18.42 2.27 17.53 2.62 16.72C2.97 15.91 3.58 15.26 4.79 13.94L14.07 3.89Z"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  ></path>
                  <path
                    d="M13 4L20 11"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinejoin="round"
                  ></path>
                </svg>
                {gate.kind === "file" ? "Ask for changes" : "Edit"}
              </Button>
              <span className="ui-gatec__spacer"></span>
              <Button
                unstyled
                type="button"
                className="ui-gatec__btn"
                onClick={() => decide(gate, "rejected")}
              >
                Reject
              </Button>
              <Button
                unstyled
                type="button"
                className="ui-gatec__btn"
                data-primary=""
                data-approve=""
                ref={(element) => {
                  approveRef.current = element;
                  if (element && wantFocus.current) {
                    wantFocus.current = false;
                    element.focus();
                  }
                }}
                onClick={() => decide(gate, "approved")}
              >
                Approve
              </Button>
            </>
          )}
        </div>
      </section>
    );
  };

  return (
    <div className={cn("ui-gatec", className)} data-state={state} onKeyDown={keys}>
      <div className="ui-gatec__summary">
        <header className="ui-gatec__bar">
          <span className="ui-gatec__mark">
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
          <span className="ui-gatec__title">{title}</span>
          {task ? (
            <span className="ui-gatec__task" dir="auto" title={task}>
              {task}
            </span>
          ) : null}
          <span className="ui-gatec__pill" data-state={state}>
            {state === "waiting" || state === "running" ? (
              <span className="ui-gatec__pulse" aria-hidden="true"></span>
            ) : null}
            {PILL_WORD[state]}
          </span>
        </header>
        <dl className="ui-gatec__stats">
          <div className="ui-gatec__stat">
            <dt>Waiting on you</dt>
            <dd>{open.length}</dd>
          </div>
          <div className="ui-gatec__stat">
            <dt>Decided</dt>
            <dd>
              {done.length}/{resolved.length}
            </dd>
          </div>
          <div className="ui-gatec__stat" data-wide="">
            <dt>Run</dt>
            <dd>
              <span
                className="ui-gatec__run"
                dir="auto"
                title={runText(open, holds, live, stoppedBy, resolved.length)}
              >
                {runText(open, holds, live, stoppedBy, resolved.length)}
              </span>
            </dd>
          </div>
        </dl>
      </div>
      <div className="ui-gatec__body">
        <div
          ref={stackRef}
          className="ui-gatec__stack"
          tabIndex={-1}
          role="group"
          aria-roledescription="stack"
          aria-label={
            top
              ? `${plural(open.length, "request")} waiting – ${index + 1} of ${open.length}`
              : "Nothing waits"
          }
          data-count={Math.min(queue.length, 3)}
          style={stackStyle}
        >
          <div className="ui-gatec__pile">
            {behind.map((gate, layer) => {
              const k = layer + 1;
              return (
                <Button
                  unstyled
                  type="button"
                  className="ui-gatec__back"
                  key={gate.id}
                  tabIndex={-1}
                  aria-hidden="true"
                  data-fresh={fresh.includes(gate.id) ? "" : undefined}
                  style={withVars({ "--ui-gatec-k": k })}
                  onClick={() => setSelectedId(gate.id)}
                >
                  <span className="ui-gatec__back-text" dir="auto">
                    {gate.action}
                  </span>
                </Button>
              );
            })}
            {leaving ? (
              <div
                className="ui-gatec__card ui-gatec__card--leaving"
                data-decision={leaving.decision}
                aria-hidden="true"
                key={`${leaving.gate.id}~out`}
              >
                <div className="ui-gatec__card-top">
                  <span className="ui-gatec__avatar" data-logo={leaving.gate.logo ? "" : undefined}>
                    {leaving.gate.logo ? (
                      <GateMark name={leaving.gate.logo} />
                    ) : leaving.gate.avatar && avatarSrc(leaving.gate.avatar) ? (
                      <img src={avatarSrc(leaving.gate.avatar)} alt="" width={20} height={20} />
                    ) : (
                      leaving.gate.agent.slice(0, 1)
                    )}
                  </span>
                  <span className="ui-gatec__card-who" dir="auto">
                    {leaving.gate.agent}
                  </span>
                  <span className="ui-gatec__badge" data-status={leaving.decision}>
                    {STATUS_WORD[leaving.decision]}
                  </span>
                </div>
                <div className="ui-gatec__card-body">
                  <p className="ui-gatec__card-action" dir="auto">
                    {leaving.gate.action}
                  </p>
                </div>
              </div>
            ) : null}
            {top ? (
              renderCard(top, {
                ref: setCardEl,
                full: expanded[top.id] ?? false,
                draft,
                editing,
              })
            ) : (
              <section className="ui-gatec__card ui-gatec__card--empty">
                <span className="ui-gatec__empty-mark" data-state={state} aria-hidden="true">
                  {stoppedBy ? <CrossIcon size={12} /> : <CheckIcon size={12} />}
                </span>
                <p className="ui-gatec__empty-title">
                  {stoppedBy
                    ? "The run stopped"
                    : live
                      ? "Nothing waits for you"
                      : resolved.length > 0
                        ? "Every gate is through"
                        : "No approvals in this run"}
                </p>
                <p className="ui-gatec__empty-sub">
                  {stoppedBy
                    ? `“${stoppedBy.action}” was rejected – nothing after it runs`
                    : live
                      ? "New requests show up here as the agents ask"
                      : "The run needed you for nothing else"}
                </p>
              </section>
            )}
          </div>
        </div>
        {top ? (
          <div className="ui-gatec__after">
            <div
              className="ui-gatec__pager"
              data-off={open.length < 2 ? "" : undefined}
              inert={open.length < 2 ? true : undefined}
            >
              <Button
                unstyled
                type="button"
                className="ui-gatec__page"
                aria-label="Previous request"
                onClick={() => move(-1)}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  style={{ transform: "rotate(90deg)" }}
                >
                  <path
                    d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  ></path>
                </svg>
              </Button>
              <span className="ui-gatec__page-n" aria-hidden="true">
                {index + 1} of {open.length}
              </span>
              <Button
                unstyled
                type="button"
                className="ui-gatec__page"
                aria-label="Next request"
                onClick={() => move(1)}
              >
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  style={{ transform: "rotate(-90deg)" }}
                >
                  <path
                    d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.8"
                  ></path>
                </svg>
              </Button>
            </div>
            {top.holds && top.holds.length > 0 ? (
              <p className="ui-gatec__holds" title={top.holds.join(", ")}>
                <LockIcon size={11} />
                <span>
                  {`Holds ${top.holds.length} ${top.holds.length === 1 ? "step" : "steps"}: `}
                  <span className="ui-gatec__held">{top.holds.join(", ")}</span>
                </span>
              </p>
            ) : null}
          </div>
        ) : null}
        {done.length > 0 ? (
          <div className="ui-gatec__done">
            <span className="ui-gatec__label">Decided</span>
            <ol className="ui-gatec__rows">
              {done.map((gate) => {
                const isOpen = expanded[gate.id] ?? false;
                return (
                  <li
                    className="ui-gatec__row"
                    key={gate.id}
                    data-status={gate.status}
                    data-open={isOpen ? "" : undefined}
                    data-fresh={fresh.includes(gate.id) ? "" : undefined}
                  >
                    <Button
                      unstyled
                      type="button"
                      className="ui-gatec__row-head"
                      aria-expanded={isOpen}
                      aria-controls={`${rid}-${gate.id}-row`}
                      onClick={() =>
                        setExpanded((previous) => ({ ...previous, [gate.id]: !isOpen }))
                      }
                    >
                      <span
                        className="ui-gatec__row-mark"
                        data-status={gate.status}
                        aria-hidden="true"
                      >
                        {gate.status === "rejected" ? <CrossIcon /> : <CheckIcon />}
                      </span>
                      <span className="ui-gatec__row-action" dir="auto" title={gate.action}>
                        {gate.action}
                      </span>
                      <span className="ui-gatec__row-who" dir="auto">
                        {gate.agent}
                      </span>
                      <span className="ui-gatec__row-outcome" data-status={gate.status}>
                        {gate.status === "rejected" ? (
                          <span className="ui-gatec__row-tag">Stopped the run</span>
                        ) : (
                          STATUS_WORD[gate.status]
                        )}
                        {gate.at ? (
                          <span className="ui-gatec__row-at">{` · ${gate.at}`}</span>
                        ) : null}
                      </span>
                      <span className="ui-gatec__row-chev" data-open={isOpen ? "" : undefined}>
                        <Chevron open={isOpen} />
                      </span>
                    </Button>
                    <div
                      className="ui-gatec__fold"
                      id={`${rid}-${gate.id}-row`}
                      data-open={isOpen ? "" : undefined}
                      inert={!isOpen}
                    >
                      <div className="ui-gatec__fold-in ui-gatec__row-body">
                        <p className="ui-gatec__card-why" dir="auto">
                          {gate.reason}
                        </p>
                        {gate.note ? (
                          <p className="ui-gatec__note" data-status={gate.status} dir="auto">
                            {gate.note}
                          </p>
                        ) : null}
                        {gate.input ? (
                          <div className="ui-gatec__section">
                            <span className="ui-gatec__label">{INPUT_LABEL[gate.kind]}</span>
                            <pre
                              className="ui-gatec__data"
                              data-mono=""
                              dir="auto"
                              tabIndex={0}
                              aria-label={INPUT_LABEL[gate.kind]}
                            >
                              {gate.input}
                            </pre>
                          </div>
                        ) : gate.diff && gate.diff.length > 0 ? (
                          renderDiff(gate, false)
                        ) : null}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : null}
      </div>
      <span className="ui-gatec__sr" role="status" aria-live="polite">
        {message}
      </span>
    </div>
  );
}

function runText(
  open: ApprovalGate[],
  holds: number,
  live: boolean,
  stoppedBy: ApprovalGate | undefined,
  total: number,
) {
  if (stoppedBy) return `Stopped at “${stoppedBy.action}”`;
  if (open.length > 0) {
    const steps =
      holds > 0 ? `${plural(holds, "step")} ${holds === 1 ? "waits" : "wait"}` : "the run waits";
    return `Paused – ${steps} on ${plural(open.length, "gate")}`;
  }
  if (live) return "Running – nothing waits";
  return total > 0 ? "Every gate is through" : "No approvals in this run";
}
