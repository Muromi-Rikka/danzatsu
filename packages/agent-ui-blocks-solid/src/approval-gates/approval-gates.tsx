/* oxlint-disable typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { GateMark } from "./approval-gates-icons";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/approval-gates/approval-gates.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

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

const Chevron = (props: { open: boolean }) => (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M18 9.00005C18 9.00005 13.5811 15 12 15C10.4188 15 6 9 6 9"
      stroke="currentColor"
      stroke-linecap="round"
      stroke-linejoin="round"
      stroke-width="1.8"
      data-open={props.open ? "" : undefined}
    ></path>
  </svg>
);

const LockIcon = (props: { size?: number }) => (
  <svg
    width={props.size ?? 11}
    height={props.size ?? 11}
    viewBox="0 0 24 24"
    fill="none"
    aria-hidden="true"
  >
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
);

const CheckIcon = (props: { size?: number }) => (
  <svg
    width={props.size ?? 10}
    height={props.size ?? 10}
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
);

const CrossIcon = (props: { size?: number }) => (
  <svg
    width={props.size ?? 10}
    height={props.size ?? 10}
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
);

export function ApprovalGates(props: ApprovalGatesProps): JSX.Element {
  const [decided, setDecided] = createSignal<Record<string, LocalDecision>>({});
  const [selectedId, setSelectedId] = createSignal<string | null>(null);
  const [editing, setEditing] = createSignal(false);
  const [draft, setDraft] = createSignal("");
  const [expanded, setExpanded] = createSignal<Record<string, boolean>>({});
  const [leaving, setLeaving] = createSignal<{
    gate: ApprovalGate;
    decision: ApprovalDecisionKind;
  } | null>(null);
  const [fresh, setFresh] = createSignal<string[]>([]);
  const [message, setMessage] = createSignal("");
  const [frontH, setFrontH] = createSignal(0);
  const [floor, setFloor] = createSignal(0);
  const rid = createUniqueId();
  let approveEl: HTMLButtonElement | undefined;
  let editEl: HTMLButtonElement | undefined;
  let stackEl: HTMLDivElement | undefined;
  let cardEl: HTMLElement | undefined;
  let inputEl: HTMLTextAreaElement | undefined;
  let wantFocus = false;
  let wantEdit = false;
  let previousTop: ApprovalGate | undefined;
  const heights = new Map<string, number>();
  let known: Set<string> | null = null;
  let currentTop: ApprovalGate | undefined;
  let observer: ResizeObserver | undefined;

  const live = () => (props.live === undefined ? false : props.live);

  const resolved = createMemo<ApprovalGate[]>(() =>
    props.gates.map((gate) => {
      const local = decided()[gate.id];
      if (!local || gate.status !== "open") return gate;
      return {
        ...gate,
        status: local.status,
        note: local.note ?? gate.note,
        at: "just now",
      };
    }),
  );
  const open = createMemo(() => resolved().filter((gate) => gate.status === "open"));
  const done = createMemo<ApprovalGate[]>(() =>
    resolved()
      .filter((gate) => gate.status !== "open")
      .map((gate, at) => {
        const local = decided()[gate.id];
        return { gate, rank: local ? 10_000 + local.order : at };
      })
      .toSorted((a, b) => b.rank - a.rank)
      .map((entry) => entry.gate),
  );
  const stoppedBy = createMemo(() => done().find((gate) => gate.status === "rejected"));
  const state = createMemo<GateState>(() => {
    if (stoppedBy()) return "stopped";
    if (open().length > 0) return "waiting";
    if (live()) return "running";
    return "done";
  });
  const top = createMemo<ApprovalGate | undefined>(() => {
    const list = open();
    return list.find((gate) => gate.id === selectedId()) ?? list[0];
  });
  const index = createMemo(() => {
    const gate = top();
    return gate ? open().indexOf(gate) : -1;
  });
  const queue = createMemo(() => {
    const gate = top();
    const list = open();
    const at = index();
    return gate ? [...list.slice(at), ...list.slice(0, at)] : [];
  });
  const behind = createMemo(() => queue().slice(1, 3));
  const holds = createMemo(() =>
    open().reduce((total, gate) => total + (gate.holds?.length ?? 0), 0),
  );

  const measure = () => {
    const gate = currentTop;
    const element = cardEl;
    if (!gate || !element) return;
    // offsetHeight is the layout box: the card animates in with a scale transform,
    // which getBoundingClientRect would report smaller than the settled card.
    const height = element.offsetHeight;
    heights.set(gate.id, height);
    let tallest = 0;
    for (const value of heights.values()) tallest = Math.max(tallest, value);
    setFrontH(() => height);
    setFloor(() => tallest);
  };

  onSettled(() => () => observer?.disconnect());

  createEffect(
    () => [top()] as const,
    ([gate]) => {
      currentTop = gate;
      if (!gate) {
        heights.clear();
        return;
      }
      measure();
    },
  );

  createEffect(
    () => [resolved(), open()] as const,
    ([list, openList]) => {
      const ids = list.map((gate) => gate.id);
      if (known === null) {
        known = new Set(ids);
        return;
      }
      const added = openList.filter((gate) => !known?.has(gate.id)).map((gate) => gate.id);
      known = new Set(ids);
      if (added.length === 0) return;
      setFresh(() => added);
      const timer = window.setTimeout(() => setFresh(() => []), 620);
      return () => window.clearTimeout(timer);
    },
  );

  createEffect(
    () => [editing()] as const,
    ([isEditing]) => {
      if (isEditing) inputEl?.focus();
    },
  );

  createEffect(
    () => [top()] as const,
    () => {
      if (!wantFocus) return;
      wantFocus = false;
      approveEl?.focus();
    },
  );

  createEffect(
    () => [editing()] as const,
    ([isEditing]) => {
      if (isEditing || !wantEdit) return;
      wantEdit = false;
      editEl?.focus();
    },
  );

  createEffect(
    () => [top(), resolved(), decided()] as const,
    ([gate, list, decisions]) => {
      const previous = previousTop;
      previousTop = gate;
      if (!previous || previous.id === gate?.id || decisions[previous.id]) return;
      const current = list.find((entry) => entry.id === previous.id);
      if (current && current.status !== "open") {
        setLeaving(() => ({
          gate: previous,
          decision: current.status as ApprovalDecisionKind,
        }));
      }
    },
  );

  createEffect(
    () => [leaving()] as const,
    ([pending]) => {
      if (!pending) return undefined;
      const timer = window.setTimeout(() => setLeaving(() => null), 360);
      return () => window.clearTimeout(timer);
    },
  );

  const isFresh = (id: string): boolean => fresh().includes(id);
  const isOpen = (id: string): boolean => expanded()[id] ?? false;

  const decide = (gate: ApprovalGate, decision: ApprovalDecisionKind, value?: string) => {
    const note =
      decision === "edited" && value !== undefined
        ? gate.kind === "file"
          ? `Asked for: ${value}`
          : `Changed to: ${value}`
        : undefined;
    const previous = decided();
    setDecided(() => ({
      ...previous,
      [gate.id]: { status: decision, note, order: Object.keys(previous).length },
    }));
    setLeaving(() => ({ gate, decision }));
    setEditing(() => false);
    setSelectedId(() => null);
    props.onDecide?.(gate.id, decision, value);
    const left = open().length - 1;
    setMessage(
      `${STATUS_WORD[decision]}: ${gate.action}. ${
        left > 0 ? `${plural(left, "request")} left` : "Nothing waits any more"
      }`,
    );
    wantFocus = true;
  };

  const move = (step: number) => {
    const list = open();
    if (list.length < 2) return;
    const at = top() ? list.indexOf(top() as ApprovalGate) : 0;
    const next = list[(at + step + list.length) % list.length];
    if (!next) return;
    const hadFocus = stackEl?.contains(document.activeElement) ?? false;
    setSelectedId(() => next.id);
    setEditing(() => false);
    if (hadFocus) wantFocus = true;
  };

  const keys = (event: KeyboardEvent & { currentTarget: HTMLElement }) => {
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("textarea")) return;
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if (open().length < 2) return;
    event.preventDefault();
    move(event.key === "ArrowRight" ? 1 : -1);
  };

  const renderDiff = (gate: ApprovalGate, full: () => boolean): JSX.Element => {
    if (!gate.diff || gate.diff.length === 0) return null;
    return (
      <div class="ui-gatec__section">
        <span class="ui-gatec__label">{INPUT_LABEL[gate.kind]}</span>
        <div
          class="ui-gatec__diff"
          tabindex={0}
          aria-label={INPUT_LABEL[gate.kind]}
          data-full={full() ? "" : undefined}
        >
          <For each={gate.diff} keyed={(file) => file.file}>
            {(file) => (
              <div class="ui-gatec__file">
                <span class="ui-gatec__file-name" dir="auto" title={file().file}>
                  {file().file}
                </span>
                <pre>
                  <For each={file().lines}>
                    {(line) => (
                      <span
                        class="ui-gatec__dl"
                        data-type={line.type === "same" ? "ctx" : line.type}
                      >
                        <span aria-hidden="true">
                          {line.type === "add" ? "+" : line.type === "del" ? "−" : ""}
                        </span>
                        {line.type === "same" ? null : (
                          <span class="ui-gatec__sr">
                            {line.type === "add" ? "Added:" : "Removed:"}
                          </span>
                        )}
                        {line.text}
                      </span>
                    )}
                  </For>
                </pre>
              </div>
            )}
          </For>
        </div>
      </div>
    );
  };

  const renderInput = (gate: ApprovalGate, full: () => boolean): JSX.Element => {
    if (!gate.input) return null;
    return (
      <div class="ui-gatec__section">
        <span class="ui-gatec__label">{INPUT_LABEL[gate.kind]}</span>
        <pre
          class="ui-gatec__data"
          data-mono=""
          data-full={full() ? "" : undefined}
          dir="auto"
          tabindex={0}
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
      ref: (element: HTMLElement) => void;
      full: () => boolean;
      draft: () => string;
      editing: () => boolean;
    },
  ): JSX.Element => {
    const avatarUrl = gate.avatar ? avatarSrc(gate.avatar) : undefined;
    return (
      <section
        class="ui-gatec__card"
        aria-label={`${gate.action} – ${STATUS_PHRASE[gate.status]}`}
        data-fresh={isFresh(gate.id) ? "" : undefined}
        ref={options.ref}
      >
        <div class="ui-gatec__card-top">
          <span class="ui-gatec__avatar" data-logo={gate.logo ? "" : undefined}>
            {gate.logo ? (
              <GateMark name={gate.logo} />
            ) : avatarUrl ? (
              <img src={avatarUrl} alt="" width={20} height={20} />
            ) : (
              gate.agent.slice(0, 1)
            )}
          </span>
          <span class="ui-gatec__card-who" dir="auto">
            <span class="ui-gatec__card-agent">{gate.agent}</span>
            {` · ${KIND_WORD[gate.kind]}`}
            {gate.at ? ` · ${gate.at}` : ""}
          </span>
          <span class="ui-gatec__badge" data-status={gate.status}>
            <LockIcon size={11} />
            Blocking
          </span>
        </div>
        <div class="ui-gatec__card-body">
          <h3 class="ui-gatec__card-action" dir="auto">
            {gate.action}
          </h3>
          <p class="ui-gatec__card-why" dir="auto">
            {gate.reason}
          </p>
          <Show when={options.editing()}>
            <div class="ui-gatec__section">
              <span class="ui-gatec__label">
                {gate.kind === "file" ? "What should change?" : INPUT_LABEL[gate.kind]}
              </span>
              <Textarea
                unstyled
                class="ui-gatec__edit"
                data-mono={gate.kind === "tool" ? "" : undefined}
                ref={(element) => {
                  inputEl = element;
                }}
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
                spellcheck={gate.kind !== "tool" ? "true" : "false"}
                value={options.draft()}
                onValueChange={(next) => setDraft(() => next)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") {
                    event.stopPropagation();
                    setEditing(() => false);
                    wantEdit = true;
                    return;
                  }
                  if (
                    event.key === "Enter" &&
                    (event.metaKey || event.ctrlKey) &&
                    options.draft().trim().length > 0
                  ) {
                    event.preventDefault();
                    decide(gate, "edited", options.draft());
                  }
                }}
                rows={
                  gate.kind === "file"
                    ? 3
                    : Math.min(9, Math.max(3, options.draft().split("\n").length + 1))
                }
              ></Textarea>
            </div>
          </Show>
          <Show when={!options.editing()}>
            <Show
              when={gate.diff && gate.diff.length > 0}
              fallback={renderInput(gate, options.full)}
            >
              {renderDiff(gate, options.full)}
            </Show>
          </Show>
          {gate.context?.length || gate.files?.length ? (
            <div class="ui-gatec__extra">
              <Button
                unstyled
                type="button"
                class="ui-gatec__more"
                aria-expanded={options.full() ? "true" : "false"}
                aria-controls={`${rid}-${gate.id}-more`}
                onClick={() =>
                  setExpanded((previous) => ({
                    ...previous,
                    [gate.id]: !options.full(),
                  }))
                }
              >
                {options.full() ? "Less context" : "Full context"}
                <span class="ui-gatec__more-chev" data-open={options.full() ? "" : undefined}>
                  <Chevron open={options.full()} />
                </span>
              </Button>
              <div
                class="ui-gatec__fold"
                id={`${rid}-${gate.id}-more`}
                data-open={options.full() ? "" : undefined}
                inert={!options.full()}
              >
                <div class="ui-gatec__fold-in">
                  {gate.context && gate.context.length > 0 ? (
                    <div class="ui-gatec__section">
                      <span class="ui-gatec__label">Before this</span>
                      <ol class="ui-gatec__context" tabindex={0} aria-label="Steps before this">
                        <For each={gate.context}>{(step) => <li dir="auto">{step}</li>}</For>
                      </ol>
                    </div>
                  ) : null}
                  {gate.files && gate.files.length > 0 ? (
                    <div class="ui-gatec__section">
                      <span class="ui-gatec__label">Touches</span>
                      <ul class="ui-gatec__files">
                        <For each={gate.files}>
                          {(file) => (
                            <li dir="auto" title={file}>
                              {file}
                            </li>
                          )}
                        </For>
                      </ul>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </div>
        <div class="ui-gatec__actions">
          <Show
            when={options.editing()}
            fallback={
              <>
                <Button
                  unstyled
                  type="button"
                  class="ui-gatec__btn"
                  data-quiet=""
                  data-edit=""
                  ref={(element) => {
                    editEl = element;
                  }}
                  onClick={() => {
                    setDraft(() => (gate.kind === "file" ? "" : (gate.input ?? "")));
                    setEditing(() => true);
                  }}
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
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
                  {gate.kind === "file" ? "Ask for changes" : "Edit"}
                </Button>
                <span class="ui-gatec__spacer"></span>
                <Button
                  unstyled
                  type="button"
                  class="ui-gatec__btn"
                  onClick={() => decide(gate, "rejected")}
                >
                  Reject
                </Button>
                <Button
                  unstyled
                  type="button"
                  class="ui-gatec__btn"
                  data-primary=""
                  data-approve=""
                  ref={(element) => {
                    approveEl = element;
                  }}
                  onClick={() => decide(gate, "approved")}
                >
                  Approve
                </Button>
              </>
            }
          >
            <Button
              unstyled
              type="button"
              class="ui-gatec__btn"
              data-quiet=""
              onClick={() => {
                setEditing(() => false);
                wantEdit = true;
              }}
            >
              Cancel
            </Button>
            <Button
              unstyled
              type="button"
              class="ui-gatec__btn"
              data-primary=""
              disabled={options.draft().trim().length === 0}
              onClick={() => decide(gate, "edited", options.draft())}
            >
              Approve with changes
            </Button>
          </Show>
        </div>
      </section>
    );
  };

  const stackStyle = () =>
    withVars({
      "--ui-gatec-front-h": `${Math.round(frontH())}px`,
      "--ui-gatec-floor": `${Math.round(floor())}px`,
    });

  const runLabel = () => runText(open(), holds(), live(), stoppedBy(), resolved().length);

  return (
    <div class={cn("ui-gatec", props.className)} data-state={state()} onKeyDown={keys}>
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
          <span class="ui-gatec__title">{props.title ?? "Approvals"}</span>
          <Show when={props.task}>
            {(task) => (
              <span class="ui-gatec__task" dir="auto" title={task()}>
                {task()}
              </span>
            )}
          </Show>
          <span class="ui-gatec__pill" data-state={state()}>
            <Show when={state() === "waiting" || state() === "running"}>
              <span class="ui-gatec__pulse" aria-hidden="true"></span>
            </Show>
            {PILL_WORD[state()]}
          </span>
        </header>
        <dl class="ui-gatec__stats">
          <div class="ui-gatec__stat">
            <dt>Waiting on you</dt>
            <dd>{open().length}</dd>
          </div>
          <div class="ui-gatec__stat">
            <dt>Decided</dt>
            <dd>
              {done().length}/{resolved().length}
            </dd>
          </div>
          <div class="ui-gatec__stat" data-wide="">
            <dt>Run</dt>
            <dd>
              <span class="ui-gatec__run" dir="auto" title={runLabel()}>
                {runLabel()}
              </span>
            </dd>
          </div>
        </dl>
      </div>
      <div class="ui-gatec__body">
        <div
          ref={(element) => {
            stackEl = element;
          }}
          class="ui-gatec__stack"
          tabindex={-1}
          role="group"
          aria-roledescription="stack"
          aria-label={
            top()
              ? `${plural(open().length, "request")} waiting – ${index() + 1} of ${open().length}`
              : "Nothing waits"
          }
          data-count={Math.min(queue().length, 3)}
          style={stackStyle()}
        >
          <div class="ui-gatec__pile">
            <For each={behind()} keyed={(gate) => gate.id}>
              {(gate, layer) => (
                <Button
                  unstyled
                  type="button"
                  class="ui-gatec__back"
                  tabindex={-1}
                  aria-hidden="true"
                  data-fresh={isFresh(gate().id) ? "" : undefined}
                  style={withVars({ "--ui-gatec-k": layer() + 1 })}
                  onClick={() => setSelectedId(() => gate().id)}
                >
                  <span class="ui-gatec__back-text" dir="auto">
                    {gate().action}
                  </span>
                </Button>
              )}
            </For>
            <Show when={leaving()}>
              {(pending) => (
                <div
                  class="ui-gatec__card ui-gatec__card--leaving"
                  data-decision={pending().decision}
                  aria-hidden="true"
                >
                  <div class="ui-gatec__card-top">
                    <span class="ui-gatec__avatar" data-logo={pending().gate.logo ? "" : undefined}>
                      {pending().gate.logo ? (
                        <GateMark name={pending().gate.logo as string} />
                      ) : avatarSrc(pending().gate.avatar as string) ? (
                        <img
                          src={avatarSrc(pending().gate.avatar as string)}
                          alt=""
                          width={20}
                          height={20}
                        />
                      ) : (
                        pending().gate.agent.slice(0, 1)
                      )}
                    </span>
                    <span class="ui-gatec__card-who" dir="auto">
                      {pending().gate.agent}
                    </span>
                    <span class="ui-gatec__badge" data-status={pending().decision}>
                      {STATUS_WORD[pending().decision]}
                    </span>
                  </div>
                  <div class="ui-gatec__card-body">
                    <p class="ui-gatec__card-action" dir="auto">
                      {pending().gate.action}
                    </p>
                  </div>
                </div>
              )}
            </Show>
            <Show
              when={top()}
              keyed
              fallback={
                <section class="ui-gatec__card ui-gatec__card--empty">
                  <span class="ui-gatec__empty-mark" data-state={state()} aria-hidden="true">
                    {stoppedBy() ? <CrossIcon size={12} /> : <CheckIcon size={12} />}
                  </span>
                  <p class="ui-gatec__empty-title">
                    {stoppedBy()
                      ? "The run stopped"
                      : live()
                        ? "Nothing waits for you"
                        : resolved().length > 0
                          ? "Every gate is through"
                          : "No approvals in this run"}
                  </p>
                  <p class="ui-gatec__empty-sub">
                    {stoppedBy()
                      ? `“${stoppedBy()?.action}” was rejected – nothing after it runs`
                      : live()
                        ? "New requests show up here as the agents ask"
                        : "The run needed you for nothing else"}
                  </p>
                </section>
              }
            >
              {(gate) =>
                renderCard(gate, {
                  ref: (element) => {
                    cardEl = element;
                    observer?.disconnect();
                    observer = new ResizeObserver(measure);
                    observer.observe(element);
                  },
                  full: () => isOpen(gate.id),
                  draft,
                  editing,
                })
              }
            </Show>
          </div>
        </div>
        <Show when={top()}>
          {(current) => (
            <div class="ui-gatec__after">
              <div
                class="ui-gatec__pager"
                data-off={open().length < 2 ? "" : undefined}
                inert={open().length < 2 ? true : undefined}
              >
                <Button
                  unstyled
                  type="button"
                  class="ui-gatec__page"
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
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="1.8"
                    ></path>
                  </svg>
                </Button>
                <span class="ui-gatec__page-n" aria-hidden="true">
                  {index() + 1} of {open().length}
                </span>
                <Button
                  unstyled
                  type="button"
                  class="ui-gatec__page"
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
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="1.8"
                    ></path>
                  </svg>
                </Button>
              </div>
              {current().holds && (current().holds as string[]).length > 0 ? (
                <p class="ui-gatec__holds" title={(current().holds as string[]).join(", ")}>
                  <LockIcon size={11} />
                  <span>
                    {`Holds ${(current().holds as string[]).length} ${
                      (current().holds as string[]).length === 1 ? "step" : "steps"
                    }: `}
                    <span class="ui-gatec__held">{(current().holds as string[]).join(", ")}</span>
                  </span>
                </p>
              ) : null}
            </div>
          )}
        </Show>
        <Show when={done().length > 0}>
          <div class="ui-gatec__done">
            <span class="ui-gatec__label">Decided</span>
            <ol class="ui-gatec__rows">
              <For each={done()} keyed={(gate) => gate.id}>
                {(gate) => {
                  const openRow = () => isOpen(gate().id);
                  return (
                    <li
                      class="ui-gatec__row"
                      data-status={gate().status}
                      data-open={openRow() ? "" : undefined}
                      data-fresh={isFresh(gate().id) ? "" : undefined}
                    >
                      <Button
                        unstyled
                        type="button"
                        class="ui-gatec__row-head"
                        aria-expanded={openRow() ? "true" : "false"}
                        aria-controls={`${rid}-${gate().id}-row`}
                        onClick={() =>
                          setExpanded((previous) => ({
                            ...previous,
                            [gate().id]: !openRow(),
                          }))
                        }
                      >
                        <span
                          class="ui-gatec__row-mark"
                          data-status={gate().status}
                          aria-hidden="true"
                        >
                          {gate().status === "rejected" ? <CrossIcon /> : <CheckIcon />}
                        </span>
                        <span class="ui-gatec__row-action" dir="auto" title={gate().action}>
                          {gate().action}
                        </span>
                        <span class="ui-gatec__row-who" dir="auto">
                          {gate().agent}
                        </span>
                        <span class="ui-gatec__row-outcome" data-status={gate().status}>
                          {gate().status === "rejected" ? (
                            <span class="ui-gatec__row-tag">Stopped the run</span>
                          ) : (
                            STATUS_WORD[gate().status]
                          )}
                          {gate().at ? (
                            <span class="ui-gatec__row-at">{` · ${gate().at}`}</span>
                          ) : null}
                        </span>
                        <span class="ui-gatec__row-chev" data-open={openRow() ? "" : undefined}>
                          <Chevron open={openRow()} />
                        </span>
                      </Button>
                      <div
                        class="ui-gatec__fold"
                        id={`${rid}-${gate().id}-row`}
                        data-open={openRow() ? "" : undefined}
                        inert={!openRow()}
                      >
                        <div class="ui-gatec__fold-in ui-gatec__row-body">
                          <p class="ui-gatec__card-why" dir="auto">
                            {gate().reason}
                          </p>
                          {gate().note ? (
                            <p class="ui-gatec__note" data-status={gate().status} dir="auto">
                              {gate().note}
                            </p>
                          ) : null}
                          {gate().input ? (
                            <div class="ui-gatec__section">
                              <span class="ui-gatec__label">{INPUT_LABEL[gate().kind]}</span>
                              <pre
                                class="ui-gatec__data"
                                data-mono=""
                                dir="auto"
                                tabindex={0}
                                aria-label={INPUT_LABEL[gate().kind]}
                              >
                                {gate().input}
                              </pre>
                            </div>
                          ) : gate().diff && (gate().diff as ApprovalDiffFile[]).length > 0 ? (
                            renderDiff(gate(), () => false)
                          ) : null}
                        </div>
                      </div>
                    </li>
                  );
                }}
              </For>
            </ol>
          </div>
        </Show>
      </div>
      <span class="ui-gatec__sr" role="status" aria-live="polite">
        {message()}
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
