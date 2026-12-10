"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import type { KeyPress } from "@danzatsu/agent-ui-core/lib/keys";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/decision-card/decision-card.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Input } from "@danzatsu/agent-ui/input";

export type DecisionKind = "decision" | "pick" | "approval";

export interface DecisionOption {
  id: string;
  title: string;
  summary?: string;
  recommended?: boolean;
  preview?: ReactNode;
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
  preview?: ReactNode;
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

/** Grey page wireframe: one bar per block, drawn from the block count, never from a capture. */
function Wire({ blocks }: { blocks: string[] }) {
  const count = Math.max(1, blocks.length);
  const inner = WIRE_HEIGHT - WIRE_PAD * 2;
  const barHeight = Math.min(7, Math.max(2, (inner - WIRE_GAP * (count - 1)) / count));
  const step = count > 1 ? (inner - barHeight) / (count - 1) : 0;
  const tones = ["ink", "mid", "soft"];

  return (
    <svg
      className="ui-dcc__wire"
      viewBox={`0 0 ${WIRE_WIDTH} ${WIRE_HEIGHT}`}
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
    >
      <rect
        className="ui-dcc__wire-page"
        x="0.5"
        y="0.5"
        width={WIRE_WIDTH - 1}
        height={WIRE_HEIGHT - 1}
        rx="3"
      />
      {Array.from({ length: count }, (_, position) => {
        const width =
          (WIRE_WIDTH - WIRE_PAD * 2) * (position === 0 ? 1 : position % 2 === 1 ? 0.72 : 0.88);
        return (
          <rect
            key={`${position}:${blocks[position] ?? "block"}`}
            data-tone={tones[Math.min(position, tones.length - 1)]}
            x={WIRE_PAD}
            y={WIRE_PAD + position * step}
            width={width}
            height={barHeight}
            rx="1.5"
          />
        );
      })}
    </svg>
  );
}

export function DecisionCard({
  decisions,
  onDecide,
  onLater,
  defaultFolded = false,
  reveal,
  labels,
  className,
}: DecisionCardProps) {
  const text = { ...DEFAULT_LABELS, ...labels };
  const [folded, setFolded] = useState(defaultFolded);
  const [answered, setAnswered] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [cursor, setCursor] = useState(0);
  const [own, setOwn] = useState("");
  const [pulse, setPulse] = useState(0);
  const [live, setLive] = useState("");
  const questionId = useId();
  const rows = useRef<Array<HTMLButtonElement | null>>([]);
  const field = useRef<HTMLInputElement | null>(null);
  const showRef = useRef<HTMLButtonElement | null>(null);
  const pending = useRef<"row" | "show" | null>(null);
  const relay = useRef<(event: KeyPress) => void>(() => undefined);

  const open = decisions.filter((decision) => !answered.includes(decision.id));
  const position = Math.min(index, Math.max(0, open.length - 1));
  const decision: Decision | undefined = open[position];
  const kind = decision?.kind ?? "decision";
  const options = decision ? rowsFor(decision, text) : [];
  const lastRow = options.length - 1;
  const ownKey = options.length + 1;
  const ready = own.trim().length > 0;

  useEffect(() => {
    relay.current = onKey;
  });

  useEffect(() => {
    const listen = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented) return;
      relay.current(event);
    };
    document.addEventListener("keydown", listen);
    return () => document.removeEventListener("keydown", listen);
  }, []);

  useEffect(() => {
    if (pulse === 0) return undefined;
    const timer = window.setTimeout(() => setPulse(0), 620);
    return () => window.clearTimeout(timer);
  }, [pulse]);

  // `reveal` is an external nudge; unfold and pulse one frame later so the
  // update does not cascade inside the effect that saw the prop change.
  useEffect(() => {
    if (reveal === undefined) return undefined;
    const frame = requestAnimationFrame(() => {
      setFolded(false);
      setPulse((count) => count + 1);
      pending.current = "row";
    });
    return () => cancelAnimationFrame(frame);
  }, [reveal]);

  useEffect(() => {
    const target = pending.current;
    if (!target) return;
    const element = target === "show" ? showRef.current : (rows.current[cursor] ?? rows.current[0]);
    if (!element) return;
    pending.current = null;
    element.focus();
  });

  const moveTo = (next: number) => {
    setCursor(next);
    rows.current[next]?.focus();
  };

  const answer = (row: Row) => {
    if (!decision) return;
    const remaining = open.filter((candidate) => candidate.id !== decision.id).length;
    setAnswered((previous) => [...previous, decision.id]);
    setOwn("");
    setCursor(0);
    pending.current = remaining > 0 ? "row" : null;
    setLive(
      `${text.answered}: ${row.title}. ${remaining > 0 ? text.waiting(remaining) : text.allDone}`,
    );
    onDecide?.(decision.id, row.answer);
    if (remaining > 0) setIndex(Math.max(0, Math.min(position, remaining - 1)));
  };

  const later = () => {
    if (folded || !decision) return;
    setFolded(true);
    pending.current = "show";
    setLive(`${text.later} – ${text.waiting(open.length)}`);
    onLater?.(decision.id);
  };

  const show = () => {
    setFolded(false);
    setCursor(0);
    setLive(`${decision?.question ?? ""}. ${text.waiting(open.length)}`);
    pending.current = "row";
  };

  const page = (step: number) => {
    if (open.length < 2) return;
    setCursor(0);
    setOwn("");
    setIndex((current) => (current + step + open.length) % open.length);
  };

  const send = () => {
    if (!decision || !ready) return;
    answer({ id: "own", title: own.trim(), answer: { text: own.trim() } });
  };

  function onKey(event: KeyPress) {
    if (event.key === "Escape") {
      if (!decision || folded) return;
      event.preventDefault();
      later();
      return;
    }
    if (!decision || folded) return;

    const inField = event.target instanceof HTMLElement && event.target.closest(".ui-dcc__input");
    if (inField) {
      if (event.key === "ArrowUp" && own.length === 0 && options.length > 0) {
        event.preventDefault();
        moveTo(lastRow);
      }
      return;
    }

    if (/^[0-9]$/.test(event.key)) {
      const digit = Number(event.key);
      if (digit >= 1 && digit <= options.length) {
        event.preventDefault();
        const row = options[digit - 1];
        if (row) answer(row);
        return;
      }
      if (digit === ownKey) {
        event.preventDefault();
        setCursor(-1);
        field.current?.focus();
      }
      return;
    }

    if (event.key === "Home" || event.key === "End") {
      if (options.length === 0) return;
      event.preventDefault();
      moveTo(event.key === "Home" ? 0 : lastRow);
      return;
    }

    const across = kind === "pick";
    const horizontal = event.key === "ArrowLeft" || event.key === "ArrowRight";
    const vertical = event.key === "ArrowUp" || event.key === "ArrowDown";
    const forward = event.key === "ArrowDown" || event.key === "ArrowRight";
    if ((across && horizontal) || (!across && vertical)) {
      if (options.length === 0) return;
      event.preventDefault();
      const leaving = !across && forward && cursor >= lastRow;
      if (leaving) {
        setCursor(-1);
        field.current?.focus();
        return;
      }
      moveTo(forward ? Math.min(lastRow, cursor + 1) : Math.max(0, cursor - 1));
      return;
    }

    if (event.key === "Enter" || event.key === " ") {
      if (options.length === 0) return;
      event.preventDefault();
      const row = options[cursor] ?? options[0];
      if (row) answer(row);
    }
  }

  const tiles = kind === "pick";
  const columns = Math.max(3, options.length);
  const box = decision ? (
    <div
      className="ui-dcc__box"
      data-pulse={pulse > 0 || undefined}
      role="group"
      aria-labelledby={questionId}
    >
      <div className="ui-dcc__head">
        <span className="ui-dcc__badge">{text.attention}</span>
        {decision?.task ? (
          <span className="ui-dcc__task" dir="auto">
            {decision.task}
          </span>
        ) : null}
        <span className="ui-dcc__tools">
          {open.length > 1 ? (
            <span className="ui-dcc__pager">
              <Button
                unstyled
                type="button"
                className="ui-dcc__page"
                data-step="prev"
                aria-label="Previous decision"
                onClick={() => page(-1)}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M15 6C15 6 9 10.42 9 12C9 13.58 15 18 15 18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </Button>
              <span
                className="ui-dcc__num ui-dcc__count"
                style={{ minWidth: `${text.of(open.length, open.length).length}ch` }}
              >
                {text.of(position + 1, open.length)}
              </span>
              <Button
                unstyled
                type="button"
                className="ui-dcc__page"
                data-step="next"
                aria-label="Next decision"
                onClick={() => page(1)}
              >
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path
                    d="M9 6C9 6 15 10.42 15 12C15 13.58 9 18 9 18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                  />
                </svg>
              </Button>
            </span>
          ) : null}
          <Button
            unstyled
            type="button"
            className="ui-dcc__link"
            aria-keyshortcuts="Escape"
            onClick={later}
          >
            {text.later}
          </Button>
        </span>
      </div>

      <div className="ui-dcc__body">
        <p id={questionId} className="ui-dcc__q" dir="auto">
          {decision.question}
        </p>

        {kind === "approval" && decision.facts && decision.facts.length > 0 ? (
          <dl className="ui-dcc__facts">
            {decision.facts.map((fact) => (
              <div key={fact.label}>
                <dt>{fact.label}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}

        {tiles ? (
          <div
            className="ui-dcc__tiles"
            role="listbox"
            aria-labelledby={questionId}
            aria-orientation="horizontal"
            data-many={options.length > 3 || undefined}
            style={withVars({ "--ui-dcc-cols": columns })}
          >
            {options.map((row, at) => (
              <Button
                unstyled
                key={row.id}
                type="button"
                role="option"
                className="ui-dcc__tile"
                data-row={at}
                aria-selected={cursor === at}
                aria-keyshortcuts={`${at + 1}`}
                tabIndex={cursor === at ? 0 : -1}
                ref={(element) => {
                  rows.current[at] = element;
                }}
                onFocus={() => setCursor(at)}
                onClick={() => answer(row)}
              >
                <span className="ui-dcc__frame">
                  {row.preview ??
                    (row.blocks && row.blocks.length > 0 ? <Wire blocks={row.blocks} /> : null)}
                </span>
                <span className="ui-dcc__row">
                  <span className="ui-dcc__key ui-dcc__num" aria-hidden="true">
                    {at + 1}
                  </span>
                  <span className="ui-dcc__text">
                    <span className="ui-dcc__title" dir="auto">
                      {row.title}
                    </span>
                    {row.summary ? (
                      <span className="ui-dcc__summary" dir="auto">
                        {row.summary}
                      </span>
                    ) : null}
                  </span>
                  {row.recommended ? (
                    <span className="ui-dcc__tag ui-dcc__tag--row">{text.recommended}</span>
                  ) : null}
                </span>
                {row.recommended ? (
                  <span className="ui-dcc__tag ui-dcc__tag--tile">{text.recommended}</span>
                ) : null}
              </Button>
            ))}
          </div>
        ) : (
          <div
            className="ui-dcc__rows"
            role="listbox"
            aria-labelledby={questionId}
            aria-orientation="vertical"
          >
            {options.map((row, at) => (
              <Button
                unstyled
                key={row.id}
                type="button"
                role="option"
                className="ui-dcc__opt"
                data-row={at}
                aria-selected={cursor === at}
                aria-keyshortcuts={`${at + 1}`}
                tabIndex={cursor === at ? 0 : -1}
                ref={(element) => {
                  rows.current[at] = element;
                }}
                onFocus={() => setCursor(at)}
                onClick={() => answer(row)}
              >
                <span className="ui-dcc__row">
                  <span className="ui-dcc__key ui-dcc__num" aria-hidden="true">
                    {at + 1}
                  </span>
                  <span className="ui-dcc__text">
                    <span className="ui-dcc__title" dir="auto">
                      {row.title}
                    </span>
                    {row.summary ? (
                      <span className="ui-dcc__summary" dir="auto">
                        {row.summary}
                      </span>
                    ) : null}
                  </span>
                  {row.recommended ? (
                    <span className="ui-dcc__tag ui-dcc__tag--row">{text.recommended}</span>
                  ) : null}
                </span>
              </Button>
            ))}
          </div>
        )}

        <div className="ui-dcc__own">
          <span className="ui-dcc__key ui-dcc__num" aria-hidden="true">
            {ownKey}
          </span>
          <Input
            unstyled
            ref={field}
            className="ui-dcc__input"
            placeholder={text.own}
            aria-label={`${text.own.replace(/…$/, "")}: ${decision.question}`}
            aria-keyshortcuts={`${ownKey}`}
            dir="auto"
            value={own}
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
            className="ui-dcc__send"
            aria-label={text.send}
            title={text.send}
            aria-disabled={!ready}
            tabIndex={ready ? 0 : -1}
            data-shown={ready || undefined}
            onClick={send}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path
                d="M12 5.5V19"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
              />
              <path
                d="M18 11C18 11 13.58 5 12 5C10.42 5 6 11 6 11"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2.2"
              />
            </svg>
          </Button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div
      className={cn("ui-dcc", className)}
      data-mode={open.length === 0 ? "none" : folded ? "min" : "full"}
    >
      <div className="ui-dcc__sr" role="status" aria-live="polite" aria-atomic="true">
        {live}
      </div>
      <div className="ui-dcc__wrap">
        <div className="ui-dcc__inner">
          {decision ? (
            folded ? (
              <div className="ui-dcc__box ui-dcc__box--min">
                <div className="ui-dcc__head">
                  <span className="ui-dcc__badge">{text.attention}</span>
                  <span className="ui-dcc__task ui-dcc__num">{text.waiting(open.length)}</span>
                  <span className="ui-dcc__tools">
                    <Button
                      unstyled
                      ref={showRef}
                      type="button"
                      className="ui-dcc__link ui-dcc__show"
                      onClick={show}
                    >
                      {text.show}
                    </Button>
                  </span>
                </div>
              </div>
            ) : (
              box
            )
          ) : null}
        </div>
      </div>
    </div>
  );
}
