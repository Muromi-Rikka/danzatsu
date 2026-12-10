/* oxlint-disable jsx-a11y/control-has-associated-label -- option rows are labelled by their text, matching the React package */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { Accessor } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import type { KeyPress } from "@danzatsu/agent-ui-core/lib/keys";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/decision-card/decision-card.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";

export type DecisionKind = "decision" | "pick" | "approval";

export interface DecisionOption {
  id: string;
  title: string;
  summary?: string;
  recommended?: boolean;
  preview?: JSX.Element;
  blocks?: string[];
}

export interface DecisionFact {
  label: string;
  value: string;
}

export interface Decision {
  id: string;
  question: string;
  task?: string;
  kind?: DecisionKind;
  options?: DecisionOption[];
  facts?: DecisionFact[];
}

export type DecisionAnswer = { option: DecisionOption } | { text: string } | "approve" | "decline";

export interface DecisionCardLabels {
  attention: string;
  later: string;
  show: string;
  recommended: string;
  approve: string;
  decline: string;
  own: string;
  send?: string;
  answered: string;
  allDone: string;
  waiting: (count: number) => string;
  of: (index: number, count: number) => string;
}

export interface DecisionCardProps {
  decisions: Decision[];
  onDecide?: (id: string, answer: DecisionAnswer) => void;
  onLater?: (id: string) => void;
  defaultFolded?: boolean;
  reveal?: number;
  labels?: Partial<DecisionCardLabels>;
  className?: string;
}

const DEFAULT_LABELS: Required<DecisionCardLabels> = {
  attention: "Needs you",
  later: "Later",
  show: "Show",
  recommended: "Recommended",
  approve: "Approve",
  decline: "Decline",
  own: "Something else…",
  send: "Send",
  answered: "Answered",
  allDone: "Nothing else waits",
  waiting: (count) =>
    count === 1 ? "1 decision waiting" : `${count.toLocaleString("en-US")} decisions waiting`,
  of: (index, count) => `${index} of ${count}`,
};

interface Row {
  id: string;
  title: string;
  summary?: string;
  recommended?: boolean;
  preview?: JSX.Element;
  blocks?: string[];
  answer: DecisionAnswer;
}

function rowsFor(decision: Decision, labels: Required<DecisionCardLabels>): Row[] {
  if (decision.kind === "approval") {
    return [
      { id: "approve", title: labels.approve, answer: "approve" },
      { id: "decline", title: labels.decline, answer: "decline" },
    ];
  }
  return (decision.options ?? []).slice(0, 5).map((option) => ({
    id: option.id,
    title: option.title,
    summary: option.summary,
    recommended: option.recommended,
    preview: option.preview,
    blocks: option.blocks,
    answer: { option },
  }));
}

const WIRE_WIDTH = 60;
const WIRE_HEIGHT = 40;
const WIRE_PAD = 4;
const WIRE_GAP = 2;

const TONES = ["ink", "mid", "soft"];

/** Grey page wireframe: one bar per block, drawn from the block count, never from a capture. */
function Wire(props: { blocks: string[] }): JSX.Element {
  const shape = createMemo(() => {
    const count = Math.max(1, props.blocks.length);
    const inner = WIRE_HEIGHT - WIRE_PAD * 2;
    const barHeight = Math.min(7, Math.max(2, (inner - WIRE_GAP * (count - 1)) / count));
    const step = count > 1 ? (inner - barHeight) / (count - 1) : 0;
    return { count, barHeight, step };
  });
  const bars = createMemo(() =>
    Array.from({ length: shape().count }, (_, position) => ({
      position,
      width: (WIRE_WIDTH - WIRE_PAD * 2) * (position === 0 ? 1 : position % 2 === 1 ? 0.72 : 0.88),
      y: WIRE_PAD + position * shape().step,
    })),
  );

  return (
    <svg
      class="ui-dcc__wire"
      viewBox={`0 0 ${WIRE_WIDTH} ${WIRE_HEIGHT}`}
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <rect
        class="ui-dcc__wire-page"
        x="0.5"
        y="0.5"
        width={WIRE_WIDTH - 1}
        height={WIRE_HEIGHT - 1}
        rx="3"
      />
      <For each={bars()}>
        {(bar) => (
          <rect
            data-tone={TONES[Math.min(bar.position, TONES.length - 1)]}
            x={WIRE_PAD}
            y={bar.y}
            width={bar.width}
            height={shape().barHeight}
            rx="1.5"
          />
        )}
      </For>
    </svg>
  );
}

export function DecisionCard(props: DecisionCardProps): JSX.Element {
  const text = createMemo<Required<DecisionCardLabels>>(() => ({
    ...DEFAULT_LABELS,
    ...props.labels,
  }));
  const [folded, setFolded] = createSignal(
    untrack(() => (props.defaultFolded === undefined ? false : props.defaultFolded)),
  );
  const [answered, setAnswered] = createSignal<string[]>([]);
  const [index, setIndex] = createSignal(0);
  const [cursor, setCursor] = createSignal(0);
  const [own, setOwn] = createSignal("");
  const [pulse, setPulse] = createSignal(0);
  const [live, setLive] = createSignal("");
  const questionId = createUniqueId();
  let field: HTMLInputElement | undefined;
  let showEl: HTMLButtonElement | undefined;
  const rowNodes = new Map<string, HTMLButtonElement>();
  let pending: "row" | "show" | null = null;

  const open = createMemo(() =>
    props.decisions.filter((decision) => !answered().includes(decision.id)),
  );
  const position = () => Math.min(index(), Math.max(0, open().length - 1));
  const decision = () => open()[position()];
  const kind = () => decision()?.kind ?? "decision";
  const options = createMemo<Row[]>(() => {
    const current = decision();
    return current ? rowsFor(current, text()) : [];
  });
  const lastRow = () => options().length - 1;
  const ownKey = () => options().length + 1;
  const ready = () => own().trim().length > 0;

  createEffect(
    () => pulse(),
    (count) => {
      if (count === 0) return undefined;
      const timer = window.setTimeout(() => setPulse(0), 620);
      return () => window.clearTimeout(timer);
    },
  );

  // `reveal` is an external nudge; unfold and pulse one frame later so the
  // update does not cascade inside the effect that saw the prop change.
  createEffect(
    () => props.reveal,
    (reveal) => {
      if (reveal === undefined) return undefined;
      const frame = requestAnimationFrame(() => {
        setFolded(false);
        setPulse((count) => count + 1);
        pending = "row";
      });
      return () => cancelAnimationFrame(frame);
    },
  );

  createEffect(
    () => [position(), cursor(), folded(), live(), answered(), pulse(), options()] as const,
    ([, cursorAt, , , , , currentOptions]) => {
      const target = pending;
      if (!target) return;
      const row = currentOptions[cursorAt] ?? currentOptions[0];
      const element = target === "show" ? showEl : row ? rowNodes.get(row.id) : undefined;
      if (!element) return;
      pending = null;
      element.focus();
    },
  );

  onSettled(() => {
    const listen = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      onKey(event);
    };
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  });

  const moveTo = (next: number) => {
    setCursor(next);
    const row = options()[next] ?? options()[0];
    if (row) rowNodes.get(row.id)?.focus();
  };

  const answer = (row: Row) => {
    const current = decision();
    if (!current) return;
    const remaining = open().filter((candidate) => candidate.id !== current.id).length;
    setAnswered((previous) => [...previous, current.id]);
    setOwn("");
    setCursor(0);
    pending = remaining > 0 ? "row" : null;
    setLive(
      `${text().answered}: ${row.title}. ${remaining > 0 ? text().waiting(remaining) : text().allDone}`,
    );
    props.onDecide?.(current.id, row.answer);
    if (remaining > 0) setIndex(Math.max(0, Math.min(position(), remaining - 1)));
  };

  const later = () => {
    const current = decision();
    if (folded() || !current) return;
    setFolded(true);
    pending = "show";
    setLive(`${text().later} – ${text().waiting(open().length)}`);
    props.onLater?.(current.id);
  };

  const show = () => {
    setFolded(false);
    setCursor(0);
    setLive(`${decision()?.question ?? ""}. ${text().waiting(open().length)}`);
    pending = "row";
  };

  const page = (step: number) => {
    if (open().length < 2) return;
    setCursor(0);
    setOwn("");
    setIndex((current) => (current + step + open().length) % open().length);
  };

  const send = () => {
    const current = decision();
    if (!current || !ready()) return;
    answer({ id: "own", title: own().trim(), answer: { text: own().trim() } });
  };

  function onKey(event: KeyPress) {
    if (event.key === "Escape") {
      if (!decision() || folded()) return;
      event.preventDefault();
      later();
      return;
    }
    if (!decision() || folded()) return;

    const inField = event.target instanceof HTMLElement && event.target.closest(".ui-dcc__input");
    if (inField) {
      if (event.key === "ArrowUp" && own().length === 0 && options().length > 0) {
        event.preventDefault();
        moveTo(lastRow());
      }
      return;
    }

    if (/^[0-9]$/.test(event.key)) {
      const digit = Number(event.key);
      if (digit >= 1 && digit <= options().length) {
        event.preventDefault();
        const row = options()[digit - 1];
        if (row) answer(row);
        return;
      }
      if (digit === ownKey()) {
        event.preventDefault();
        setCursor(-1);
        field?.focus();
      }
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      if (options().length === 0) return;
      event.preventDefault();
      moveTo(event.key === "Home" ? 0 : lastRow());
      return;
    }

    const across = kind() === "pick";
    const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
    const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
    const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
    if ((across && horizontal) || (!across && vertical)) {
      if (options().length === 0) return;
      event.preventDefault();
      const leaving = !across && forward && cursor() >= lastRow();
      if (leaving) {
        setCursor(-1);
        field?.focus();
        return;
      }
      moveTo(forward ? Math.min(lastRow(), cursor() + 1) : Math.max(0, cursor() - 1));
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      if (options().length === 0) return;
      event.preventDefault();
      const row = options()[cursor()] ?? options()[0];
      if (row) answer(row);
    }
  }

  function rowsBlock(): JSX.Element {
    return (
      <div
        class="ui-dcc__rows"
        role="listbox"
        aria-labelledby={questionId}
        aria-orientation="vertical"
      >
        <For each={options()} keyed={(row) => row.id}>
          {(row, at) => {
            onSettled(() => () => rowNodes.delete(row().id));
            return (
              <Button
                unstyled
                type="button"
                role="option"
                class="ui-dcc__opt"
                data-row={at()}
                aria-selected={cursor() === at() ? "true" : "false"}
                aria-keyshortcuts={`${at() + 1}`}
                tabindex={cursor() === at() ? 0 : -1}
                ref={(element) => {
                  rowNodes.set(row().id, element);
                }}
                onFocusIn={() => setCursor(at())}
                onClick={() => answer(row())}
              >
                <span class="ui-dcc__row">
                  <span class="ui-dcc__key ui-dcc__num" aria-hidden="true">
                    {at() + 1}
                  </span>
                  <span class="ui-dcc__text">
                    <span class="ui-dcc__title" dir="auto">
                      {row().title}
                    </span>
                    <Show when={row().summary}>
                      <span class="ui-dcc__summary" dir="auto">
                        {row().summary}
                      </span>
                    </Show>
                  </span>
                  <Show when={row().recommended}>
                    <span class="ui-dcc__tag ui-dcc__tag--row">{text().recommended}</span>
                  </Show>
                </span>
              </Button>
            );
          }}
        </For>
      </div>
    );
  }

  function tilesBlock(): JSX.Element {
    return (
      <div
        class="ui-dcc__tiles"
        role="listbox"
        aria-labelledby={questionId}
        aria-orientation="horizontal"
        data-many={options().length > 3 ? "true" : undefined}
        style={withVars({ "--ui-dcc-cols": Math.max(3, options().length) })}
      >
        <For each={options()} keyed={(row) => row.id}>
          {(row, at) => {
            onSettled(() => () => rowNodes.delete(row().id));
            return (
              <Button
                unstyled
                type="button"
                role="option"
                class="ui-dcc__tile"
                data-row={at()}
                aria-selected={cursor() === at() ? "true" : "false"}
                aria-keyshortcuts={`${at() + 1}`}
                tabindex={cursor() === at() ? 0 : -1}
                ref={(element) => {
                  rowNodes.set(row().id, element);
                }}
                onFocusIn={() => setCursor(at())}
                onClick={() => answer(row())}
              >
                <span class="ui-dcc__frame">
                  {row().preview ?? (
                    <Show when={row().blocks?.length}>
                      <Wire blocks={row().blocks!} />
                    </Show>
                  )}
                </span>
                <span class="ui-dcc__row">
                  <span class="ui-dcc__key ui-dcc__num" aria-hidden="true">
                    {at() + 1}
                  </span>
                  <span class="ui-dcc__text">
                    <span class="ui-dcc__title" dir="auto">
                      {row().title}
                    </span>
                    <Show when={row().summary}>
                      <span class="ui-dcc__summary" dir="auto">
                        {row().summary}
                      </span>
                    </Show>
                  </span>
                  <Show when={row().recommended}>
                    <span class="ui-dcc__tag ui-dcc__tag--row">{text().recommended}</span>
                  </Show>
                </span>
                <Show when={row().recommended}>
                  <span class="ui-dcc__tag ui-dcc__tag--tile">{text().recommended}</span>
                </Show>
              </Button>
            );
          }}
        </For>
      </div>
    );
  }

  function box(current: Accessor<Decision>): JSX.Element {
    return (
      <div
        class="ui-dcc__box"
        data-pulse={pulse() > 0 ? "true" : undefined}
        role="group"
        aria-labelledby={questionId}
      >
        <div class="ui-dcc__head">
          <span class="ui-dcc__badge">{text().attention}</span>
          <Show when={current().task}>
            <span class="ui-dcc__task" dir="auto">
              {current().task}
            </span>
          </Show>
          <span class="ui-dcc__tools">
            <Show when={open().length > 1}>
              <span class="ui-dcc__pager">
                <Button
                  unstyled
                  type="button"
                  class="ui-dcc__page"
                  data-step="prev"
                  aria-label="Previous decision"
                  onClick={() => page(-1)}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M15 6C15 6 9 10.42 9 12C9 13.58 15 18 15 18"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                    />
                  </svg>
                </Button>
                <span
                  class="ui-dcc__num ui-dcc__count"
                  style={{ "min-width": `${text().of(open().length, open().length).length}ch` }}
                >
                  {text().of(position() + 1, open().length)}
                </span>
                <Button
                  unstyled
                  type="button"
                  class="ui-dcc__page"
                  data-step="next"
                  aria-label="Next decision"
                  onClick={() => page(1)}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d="M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18"
                      stroke="currentColor"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      stroke-width="2"
                    />
                  </svg>
                </Button>
              </span>
            </Show>
            <Button
              unstyled
              type="button"
              class="ui-dcc__link"
              aria-keyshortcuts="Escape"
              onClick={later}
            >
              {text().later}
            </Button>
          </span>
        </div>

        <div class="ui-dcc__body">
          <p id={questionId} class="ui-dcc__q" dir="auto">
            {current().question}
          </p>

          <Show when={kind() === "approval" && current().facts?.length}>
            <dl class="ui-dcc__facts">
              <For each={current().facts}>
                {(fact) => (
                  <div>
                    <dt>{fact.label}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                )}
              </For>
            </dl>
          </Show>

          <Show when={kind() === "pick"} fallback={rowsBlock()}>
            {tilesBlock()}
          </Show>

          <div class="ui-dcc__own">
            <span class="ui-dcc__key ui-dcc__num" aria-hidden="true">
              {ownKey()}
            </span>
            <Input
              unstyled
              ref={(element) => {
                field = element;
              }}
              class="ui-dcc__input"
              placeholder={text().own}
              aria-label={`${text().own.replace(/…$/, "")}: ${current().question}`}
              aria-keyshortcuts={`${ownKey()}`}
              dir="auto"
              value={own()}
              onValueChange={(next) => {
                setOwn(next);
                setCursor(-1);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  send();
                }
              }}
            />
            <Button
              unstyled
              type="button"
              class="ui-dcc__send"
              aria-label={text().send}
              title={text().send}
              aria-disabled={ready() ? "false" : "true"}
              tabindex={ready() ? 0 : -1}
              data-shown={ready() ? "true" : undefined}
              onClick={send}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M12 5.5V19"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2.2"
                />
                <path
                  d="M18 11C18 11 13.58 5 12 5C10.42 5 6 11 6 11"
                  stroke="currentColor"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="2.2"
                />
              </svg>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  function minBox(): JSX.Element {
    return (
      <div class="ui-dcc__box ui-dcc__box--min">
        <div class="ui-dcc__head">
          <span class="ui-dcc__badge">{text().attention}</span>
          <span class="ui-dcc__task ui-dcc__num">{text().waiting(open().length)}</span>
          <span class="ui-dcc__tools">
            <Button
              unstyled
              ref={(element) => {
                showEl = element;
              }}
              type="button"
              class="ui-dcc__link ui-dcc__show"
              onClick={show}
            >
              {text().show}
            </Button>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      class={cn("ui-dcc", props.className)}
      data-mode={open().length === 0 ? "none" : folded() ? "min" : "full"}
    >
      <div class="ui-dcc__sr" role="status" aria-live="polite" aria-atomic="true">
        {live()}
      </div>
      <div class="ui-dcc__wrap">
        <div class="ui-dcc__inner">
          <Show when={decision()}>
            {(current) => (
              <Show when={folded()} fallback={box(current)}>
                {minBox()}
              </Show>
            )}
          </Show>
        </div>
      </div>
    </div>
  );
}
