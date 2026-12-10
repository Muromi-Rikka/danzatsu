"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatClock } from "@danzatsu/agent-ui-core/lib/scale";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-sequence/agent-sequence.css";
import { Button } from "@danzatsu/agent-ui/button";

export type SeqKind = "person" | "agent" | "tool";
export type SeqMessageKind = "call" | "reply";
export type SeqStatus = "failed" | "waiting";

export interface SeqParticipant {
  id: string;
  name: string;
  kind?: SeqKind;
  logo?: ReactNode;
  color?: string;
  model?: string;
  description?: string;
}

export interface SeqMessage {
  id: string;
  from: string;
  to: string;
  label?: string;
  at?: number;
  kind?: SeqMessageKind;
  replyTo?: string;
  status?: SeqStatus;
  frame?: string;
  detail?: string;
}

export interface AgentSequenceProps {
  participants: SeqParticipant[];
  messages: SeqMessage[];
  title?: string;
  running?: boolean;
  times?: boolean;
  onSelect?: (message: SeqMessage | null) => void;
  renderTime?: (ms: number) => string;
  className?: string;
}

const ROW = 44;
const ROW_SELF = 52;
const MIN_BODY = 68;
const HOUR = 60 * 60 * 1000;

const PALETTE = [
  "rgba(166, 81, 240, 0.85)",
  "rgba(20, 179, 240, 0.85)",
  "rgba(224, 138, 0, 0.85)",
  "rgba(236, 72, 153, 0.85)",
  "rgba(20, 184, 166, 0.85)",
];

const defaultRenderTime = (ms: number): string => {
  const seconds = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000));
  return seconds >= 3600
    ? `${Math.floor(seconds / 3600)}:${String(Math.floor((seconds % 3600) / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
    : formatClock(seconds);
};

const fnv1a = (value: string): number => {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
};

const bitsOf = (id: string): boolean[] => {
  const hash = fnv1a(id);
  const bits = Array.from({ length: 9 }, (_, index) => ((hash >>> index) & 1) === 1);
  if (bits.every((bit) => !bit)) bits[4] = true;
  return bits;
};

const isTime = (value: number | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value);

interface Row {
  message: SeqMessage;
  index: number;
  from: number;
  to: number;
  start: number;
  end: number;
  self: boolean;
  color: string;
  top: number;
  height: number;
}

interface OpenCard {
  kind: "message" | "participant";
  id: string;
}

export function AgentSequence({
  participants,
  messages,
  title,
  running = true,
  times,
  onSelect,
  renderTime = defaultRenderTime,
  className,
}: AgentSequenceProps) {
  const known = useMemo(() => {
    const seen = new Map<string, SeqParticipant>();
    for (const participant of participants)
      if (!seen.has(participant.id)) seen.set(participant.id, participant);
    return [...seen.values()];
  }, [participants]);

  const columns = useMemo(
    () => new Map(known.map((participant, index) => [participant.id, index])),
    [known],
  );

  const colors = useMemo(() => {
    const map = new Map<string, string>();
    let agents = 0;
    for (const participant of known) {
      if (participant.color) map.set(participant.id, participant.color);
      else if ((participant.kind ?? "agent") === "person")
        map.set(participant.id, "var(--ui-asqc-person)");
      else if ((participant.kind ?? "agent") === "tool")
        map.set(participant.id, "var(--ui-asqc-tool)");
      else if (agents === 0) {
        map.set(participant.id, "var(--ui-asqc-blue)");
        agents += 1;
      } else {
        map.set(participant.id, PALETTE[(agents - 1) % PALETTE.length]!);
        agents += 1;
      }
    }
    return map;
  }, [known]);

  const colorOf = useCallback(
    (id: string): string => colors.get(id) ?? "var(--ui-asqc-blue)",
    [colors],
  );

  const clean = useMemo(
    () => messages.filter((message) => columns.has(message.from) && columns.has(message.to)),
    [messages, columns],
  );

  const replies = useMemo(() => {
    const map = new Map<string, SeqMessage>();
    for (const message of clean) if (message.replyTo) map.set(message.replyTo, message);
    return map;
  }, [clean]);

  const count = Math.max(1, known.length);

  const rows: Row[] = useMemo(() => {
    const built: Row[] = [];
    let top = 0;
    clean.forEach((message, index) => {
      const from = columns.get(message.from) ?? 0;
      const to = columns.get(message.to) ?? 0;
      const self = from === to;
      const height = self ? ROW_SELF : ROW;
      built.push({
        message,
        index,
        from,
        to,
        start: Math.min(from, to),
        end: Math.max(from, to),
        self,
        color: colorOf(message.from),
        top,
        height,
      });
      top += height;
    });
    return built;
  }, [clean, columns, colorOf]);

  const bodyHeight = Math.max(
    MIN_BODY,
    rows.reduce((sum, row) => sum + row.height, 0),
  );

  const hasAt = clean.some((message) => isTime(message.at));
  const gutter = times === false ? 0 : times === true ? 1 : clean.length === 0 || hasAt ? 1 : 0;
  const hours = clean.some((message) => isTime(message.at) && message.at >= HOUR);
  const lastAt = clean.reduce(
    (max, message) => (isTime(message.at) ? Math.max(max, message.at) : max),
    0,
  );
  const failed = clean.filter((message) => message.status === "failed").length;

  const working = useMemo(() => {
    const set = new Set<string>();
    for (const row of rows) {
      if ((row.message.kind ?? "call") !== "call") continue;
      if (row.self) continue;
      if (replies.has(row.message.id)) continue;
      if (!running) continue;
      set.add(row.message.to);
    }
    return set;
  }, [rows, replies, running]);

  const bars = useMemo(() => {
    const list: { id: string; column: number; top: number; height: number; open: boolean }[] = [];
    for (const row of rows) {
      if ((row.message.kind ?? "call") !== "call") continue;
      if (row.self) continue;
      const reply = replies.get(row.message.id);
      const replyRow = reply
        ? rows.find((candidate) => candidate.message.id === reply.id)
        : undefined;
      const start = row.top + 26;
      const end = replyRow ? replyRow.top + 26 : bodyHeight - 6;
      list.push({
        id: row.message.id,
        column: row.to,
        top: start,
        height: Math.max(8, end - start),
        open: !replyRow && running,
      });
    }
    return list;
  }, [rows, replies, running, bodyHeight]);

  const frames = useMemo(() => {
    const groups: { frame: string; first: Row; last: Row }[] = [];
    for (const row of rows) {
      const frame = row.message.frame;
      if (!frame) continue;
      const last = groups.at(-1);
      if (last && last.frame === frame && last.last.index === row.index - 1) last.last = row;
      else groups.push({ frame, first: row, last: row });
    }
    return groups;
  }, [rows]);

  const [card, setCard] = useState<OpenCard | null>(null);
  const [focusRow, setFocusRow] = useState(0);
  const [drawn, setDrawn] = useState<string[]>([]);
  const [edges, setEdges] = useState({ start: false, end: false });

  const announce = useMemo(() => {
    const last = clean.at(-1);
    if (!last) return "";
    const from = known[columns.get(last.from) ?? 0]?.name ?? last.from;
    const to = known[columns.get(last.to) ?? 0]?.name ?? last.to;
    return `${from} to ${to}: ${last.label ?? ""}`;
  }, [clean, known, columns]);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLOListElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const anchors = useRef(new Map<string, HTMLElement>());

  const fresh = useMemo(
    () =>
      new Set(clean.filter((message) => !drawn.includes(message.id)).map((message) => message.id)),
    [clean, drawn],
  );

  useEffect(() => {
    if (fresh.size === 0) return undefined;
    const ids = clean.map((message) => message.id);
    const timer = setTimeout(() => setDrawn(ids), 1160);
    return () => clearTimeout(timer);
  }, [clean, fresh]);

  const measureEdges = useCallback(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const start = scroller.scrollLeft > 1;
    const end = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;
    setEdges((current) =>
      current.start === start && current.end === end ? current : { start, end },
    );
  }, []);

  useEffect(() => {
    measureEdges();
    const scroller = scrollerRef.current;
    if (!scroller || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => measureEdges());
    observer.observe(scroller);
    return () => observer.disconnect();
  }, [measureEdges]);

  const place = useCallback(() => {
    const element = cardRef.current;
    const anchor = card ? anchors.current.get(`${card.kind}:${card.id}`) : null;
    if (!element || !anchor) return;
    const box = anchor.getBoundingClientRect();
    const frame = scrollerRef.current?.getBoundingClientRect();
    const width = Math.min(248, window.innerWidth - 24);
    const height = element.offsetHeight || 120;
    const min = frame ? frame.left + 8 : 8;
    const max = (frame ? frame.right : window.innerWidth) - 8;
    const clamp = (value: number) => Math.min(Math.max(value, min), Math.max(min, max - width));
    let left: number;
    let top: number;
    if (window.innerWidth < 480) {
      left = clamp(box.left);
      top = box.bottom + 6;
    } else if (card?.kind === "participant") {
      left = clamp(box.left + box.width / 2 - width / 2);
      top = box.bottom + 6;
    } else {
      const right = box.right + 8;
      left = right + width <= max ? right : clamp(box.left - width - 8);
      top = box.top - 4;
    }
    const ceiling = frame ? frame.bottom : window.innerHeight;
    top = Math.min(top, Math.max(8, ceiling - height - 8));
    element.style.left = `${Math.round(left)}px`;
    element.style.top = `${Math.round(top)}px`;
  }, [card]);

  useEffect(() => {
    const element = cardRef.current;
    if (!card || !element) return undefined;
    const anchor = anchors.current.get(`${card.kind}:${card.id}`);
    if (!anchor) return undefined;
    place();
    try {
      element.showPopover?.();
    } catch {
      /* jsdom or an already-open popover */
    }
    const onScroll = () => {
      const scroller = scrollerRef.current?.getBoundingClientRect();
      const box = anchor.getBoundingClientRect();
      if (scroller && (box.bottom < scroller.top || box.top > scroller.bottom)) {
        setCard(null);
        return;
      }
      place();
    };
    const scroller = scrollerRef.current;
    scroller?.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true, capture: true });
    window.addEventListener("resize", onScroll);
    const close = element.querySelector<HTMLElement>(".ui-asqc__card-close");
    close?.focus();
    return () => {
      scroller?.removeEventListener("scroll", onScroll);
      window.removeEventListener("scroll", onScroll, { capture: true });
      window.removeEventListener("resize", onScroll);
      try {
        element.hidePopover?.();
      } catch {
        /* not open */
      }
    };
  }, [card, place]);

  const toggleMessage = (row: Row) => {
    const open = card?.kind === "message" && card.id === row.message.id;
    setCard(open ? null : { kind: "message", id: row.message.id });
    onSelect?.(open ? null : row.message);
  };

  const focusAt = (index: number) => {
    if (rows.length === 0) return;
    const clamped = Math.max(0, Math.min(rows.length - 1, index));
    setFocusRow(clamped);
    listRef.current
      ?.querySelector<HTMLElement>(`[data-seq-message="${rows[clamped]?.message.id}"]`)
      ?.focus();
  };

  const onListKey = (event: KeyboardEvent<HTMLOListElement>) => {
    if (event.defaultPrevented) return;
    if (rows.length === 0) return;
    const key = event.key;
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      focusAt(focusRow + (key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (key === "Home" || key === "End") {
      event.preventDefault();
      focusAt(key === "Home" ? 0 : rows.length - 1);
      return;
    }
    if (key === "Enter" || key === " ") {
      const row = rows[focusRow];
      if (!row) return;
      event.preventDefault();
      toggleMessage(row);
    }
  };

  useEffect(() => {
    if (!card) return undefined;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const previous = card;
      setCard(null);
      if (previous.kind === "message") {
        onSelect?.(null);
        listRef.current?.querySelector<HTMLElement>(`[data-seq-message="${previous.id}"]`)?.focus();
      } else {
        anchors.current.get(`participant:${previous.id}`)?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [card, onSelect]);

  const xOf = (column: number): string =>
    `calc(var(--ui-asqc-g) + (100% - var(--ui-asqc-g)) * ${(column + 0.5) / count})`;
  const laneLeft = (column: number): string =>
    `calc(var(--ui-asqc-g) + (100% - var(--ui-asqc-g)) * ${column / count})`;
  const laneWidth = (span: number): string => `calc((100% - var(--ui-asqc-g)) * ${span / count})`;
  const chipMax = `calc(calc((100% - var(--ui-asqc-g)) * ${1 / count}) - 6px)`;

  const heading = title ?? "Sequence";
  const openRow =
    card?.kind === "message" ? (rows.find((row) => row.message.id === card.id) ?? null) : null;
  const openParticipant =
    card?.kind === "participant" ? (known.find((entry) => entry.id === card.id) ?? null) : null;

  const messageName = (row: Row): string => {
    const from = known[row.from]?.name ?? row.message.from;
    const to = known[row.to]?.name ?? row.message.to;
    const words = [`${from} to ${to}`];
    if (row.message.label) words.push(row.message.label);
    if (row.message.kind === "reply") words.push("reply");
    if (row.message.status) words.push(row.message.status);
    if (isTime(row.message.at)) words.push(renderTime(row.message.at));
    return words.join(", ");
  };

  return (
    <section
      className={cn("ui-asqc", className)}
      aria-label={heading}
      data-hours={hours ? "" : undefined}
      style={withVars({
        "--ui-asqc-n": count,
        "--ui-asqc-gw": gutter,
      })}
    >
      <div className="ui-asqc__bar">
        <p className="ui-asqc__title" dir="auto" title={heading}>
          {heading}
        </p>
        <p className="ui-asqc__sum">
          {working.size > 0 ? (
            <span className="ui-asqc__sum-run">{working.size} working</span>
          ) : null}
          {failed > 0 ? <span className="ui-asqc__sum-fail">{failed} failed</span> : null}
          <span>{clean.length} messages</span>
          {clean.length > 0 ? <span>{renderTime(lastAt)}</span> : null}
        </p>
      </div>

      <div
        className="ui-asqc__scroll"
        ref={scrollerRef}
        data-more-start={edges.start ? "" : undefined}
        data-more-end={edges.end ? "" : undefined}
        onScroll={measureEdges}
      >
        <div className="ui-asqc__canvas">
          <div className="ui-asqc__heads">
            {known.map((participant, index) => {
              const color = colorOf(participant.id);
              return (
                <Button
                  unstyled
                  type="button"
                  key={participant.id}
                  className="ui-asqc__head-chip"
                  data-kind={participant.kind ?? "agent"}
                  data-open={
                    card?.kind === "participant" && card.id === participant.id ? "" : undefined
                  }
                  aria-haspopup="dialog"
                  aria-expanded={card?.kind === "participant" && card.id === participant.id}
                  title={participant.name}
                  ref={(node) => {
                    if (node) anchors.current.set(`participant:${participant.id}`, node);
                  }}
                  style={withVars({
                    left: xOf(index),
                    maxWidth: chipMax,
                    "--ui-asqc-c": color,
                  })}
                  onClick={() =>
                    setCard((current) =>
                      current?.kind === "participant" && current.id === participant.id
                        ? null
                        : { kind: "participant", id: participant.id },
                    )
                  }
                >
                  {participant.logo ? (
                    <span className="ui-asqc__logo">{participant.logo}</span>
                  ) : (
                    <span
                      className="ui-asqc__mark"
                      data-person={(participant.kind ?? "agent") === "person" ? "" : undefined}
                      data-busy={
                        running &&
                        (participant.kind ?? "agent") === "agent" &&
                        working.has(participant.id)
                          ? ""
                          : undefined
                      }
                    >
                      {bitsOf(participant.id).map((on, bit) => (
                        <i
                          // Positional list whose rows never reorder.
                          // eslint-disable-next-line react/no-array-index-key
                          key={bit}
                          data-on={on ? "" : undefined}
                          style={{ animationDelay: `${((bit % 3) + Math.floor(bit / 3)) * 120}ms` }}
                        />
                      ))}
                    </span>
                  )}
                  <span className="ui-asqc__name" dir="auto">
                    {participant.name}
                  </span>
                </Button>
              );
            })}
          </div>

          <div className="ui-asqc__body" style={{ height: `${bodyHeight}px` }}>
            {known.map((participant, index) => (
              <i
                key={`life-${participant.id}`}
                className="ui-asqc__life"
                aria-hidden="true"
                style={{ left: xOf(index), top: "-8px", height: `${bodyHeight + 8}px` }}
              />
            ))}

            {frames.map((group) => {
              const top = group.first.top - 4;
              const height = group.last.top + group.last.height + 4 - top;
              return (
                <div
                  key={`frame-${group.first.message.id}`}
                  className="ui-asqc__frame"
                  aria-hidden="true"
                  style={{
                    left: laneLeft(group.first.start),
                    width: laneWidth(group.first.end - group.first.start + 1),
                    top: `${top}px`,
                    height: `${height}px`,
                  }}
                >
                  <b>{group.frame}</b>
                </div>
              );
            })}

            {bars.map((bar) => (
              <i
                key={`bar-${bar.id}`}
                className="ui-asqc__busy"
                aria-hidden="true"
                data-open={bar.open ? "" : undefined}
                data-fresh={fresh.has(bar.id) ? "" : undefined}
                style={withVars({
                  left: `calc(${xOf(bar.column)} - 3px)`,
                  top: `${bar.top}px`,
                  height: `${bar.height}px`,
                  "--ui-asqc-c": colorOf(
                    rows.find((row) => row.message.id === bar.id)?.message.to ?? "",
                  ),
                })}
              />
            ))}

            <ol className="ui-asqc__list" ref={listRef} onKeyDown={onListKey} aria-label="Messages">
              {rows.map((row) => {
                const open = card?.kind === "message" && card.id === row.message.id;
                const tag = (
                  <span className="ui-asqc__tag" title={row.message.label ?? undefined}>
                    {row.message.label ?? ""}
                  </span>
                );
                return (
                  <li
                    key={row.message.id}
                    className="ui-asqc__msg"
                    data-seq-message={row.message.id}
                    data-kind={row.message.kind ?? "call"}
                    data-reply={(row.message.kind ?? "call") === "reply" ? "" : undefined}
                    data-self={row.self ? "" : undefined}
                    data-state={row.message.status}
                    data-open={open ? "" : undefined}
                    data-dim={card?.kind === "message" && !open ? "" : undefined}
                    aria-label={messageName(row)}
                    tabIndex={row.index === focusRow ? 0 : -1}
                    ref={(node) => {
                      if (node) anchors.current.set(`message:${row.message.id}`, node);
                    }}
                    style={withVars({
                      top: `${row.top}px`,
                      "--ui-asqc-c": row.color,
                    })}
                    onClick={() => toggleMessage(row)}
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") return;
                      event.preventDefault();
                      toggleMessage(row);
                    }}
                    onFocus={() => setFocusRow(row.index)}
                  >
                    {gutter ? (
                      <span className="ui-asqc__time">
                        {isTime(row.message.at) ? renderTime(row.message.at) : ""}
                      </span>
                    ) : null}

                    {row.self ? (
                      <>
                        <svg
                          className="ui-asqc__loop"
                          aria-hidden="true"
                          width="22"
                          height="34"
                          viewBox="0 0 22 34"
                          fill="none"
                          style={{
                            left:
                              row.from >= count - 1
                                ? `calc(${xOf(row.from)} - 22px)`
                                : xOf(row.from),
                          }}
                        >
                          <path
                            d={
                              row.from >= count - 1
                                ? "M22 2H6Q0 2 0 10V24Q0 32 6 32H20"
                                : "M0 2H16Q22 2 22 10V24Q22 32 16 32H2"
                            }
                          />
                          <path
                            className="ui-asqc__loop-head"
                            d={row.from >= count - 1 ? "M22 2 16 -2 16 6Z" : "M0 2 6 -2 6 6Z"}
                          />
                        </svg>
                        <div
                          className="ui-asqc__label ui-asqc__label--self"
                          data-left={row.from >= count - 1 ? "" : undefined}
                          style={{
                            left:
                              row.from >= count - 1
                                ? `calc(${xOf(row.from)} - 34px)`
                                : `calc(${xOf(row.from)} + 34px)`,
                            width: "min(240px, 45%)",
                          }}
                        >
                          {tag}
                        </div>
                      </>
                    ) : (
                      <>
                        <div
                          className="ui-asqc__arrow"
                          data-left={row.to < row.from ? "" : undefined}
                          aria-hidden="true"
                          style={{
                            left: xOf(Math.min(row.from, row.to)),
                            width: `calc((100% - var(--ui-asqc-g)) * ${Math.abs(row.to - row.from) / count})`,
                          }}
                        >
                          <i className="ui-asqc__line" />
                          {row.message.status === "failed" ? (
                            <svg
                              className="ui-asqc__head"
                              data-cross=""
                              width="8"
                              height="8"
                              viewBox="0 0 8 8"
                              aria-hidden="true"
                            >
                              <path d="M1 1 7 7M7 1 1 7" />
                            </svg>
                          ) : (
                            <svg
                              className="ui-asqc__head"
                              width="8"
                              height="10"
                              viewBox="0 0 8 10"
                              aria-hidden="true"
                            >
                              <path d="M0 0 8 5 0 10Z" fill="currentColor" />
                            </svg>
                          )}
                          <i className="ui-asqc__tip" />
                        </div>
                        <div
                          className="ui-asqc__label"
                          style={{
                            left: xOf(Math.min(row.from, row.to)),
                            width: `calc((100% - var(--ui-asqc-g)) * ${Math.abs(row.to - row.from) / count})`,
                          }}
                        >
                          {tag}
                        </div>
                      </>
                    )}
                  </li>
                );
              })}
            </ol>

            {rows.length === 0 ? <p className="ui-asqc__empty">No messages yet</p> : null}
          </div>
        </div>
      </div>

      <span className="ui-asqc__sr" aria-live="polite">
        {announce}
      </span>

      <div
        className="ui-asqc__card"
        ref={cardRef}
        popover="manual"
        role="dialog"
        aria-label={
          openParticipant ? openParticipant.name : openRow ? messageName(openRow) : "Details"
        }
        style={openRow ? withVars({ "--ui-asqc-c": openRow.color }) : undefined}
      >
        {openParticipant ? (
          <div className="ui-asqc__card-msg">
            <div className="ui-asqc__card-top">
              <span className="ui-asqc__card-name">{openParticipant.name}</span>
              <Button
                unstyled
                type="button"
                className="ui-asqc__card-close"
                aria-label="Close"
                onClick={() => setCard(null)}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path
                    d="M1 1 9 9M9 1 1 9"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                </svg>
              </Button>
            </div>
            <div className="ui-asqc__card-tags">
              <span className="ui-asqc__chip">{openParticipant.kind ?? "agent"}</span>
              {openParticipant.model ? (
                <span className="ui-asqc__chip">{openParticipant.model}</span>
              ) : null}
            </div>
            {openParticipant.description ? (
              <p className="ui-asqc__card-text">{openParticipant.description}</p>
            ) : null}
            {working.has(openParticipant.id) ? (
              <div className="ui-asqc__card-meta">
                <span>Working now</span>
              </div>
            ) : null}
          </div>
        ) : openRow ? (
          <div className="ui-asqc__card-msg">
            <div className="ui-asqc__card-top">
              <span className="ui-asqc__card-route">
                <span className="ui-asqc__card-who">{known[openRow.from]?.name}</span>
                <span className="ui-asqc__card-to" aria-hidden="true">
                  →
                </span>
                <span className="ui-asqc__card-who">{known[openRow.to]?.name}</span>
              </span>
              <Button
                unstyled
                type="button"
                className="ui-asqc__card-close"
                aria-label="Close"
                onClick={() => setCard(null)}
              >
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path
                    d="M1 1 9 9M9 1 1 9"
                    stroke="currentColor"
                    strokeWidth="1.25"
                    strokeLinecap="round"
                  />
                </svg>
              </Button>
            </div>
            {openRow.message.label ? (
              <p className="ui-asqc__card-label">{openRow.message.label}</p>
            ) : null}
            {openRow.message.detail ? (
              <pre className="ui-asqc__card-detail">{openRow.message.detail}</pre>
            ) : null}
            <div className="ui-asqc__card-tags">
              <span className="ui-asqc__chip" data-tone="msg">
                {openRow.message.kind ?? "call"}
              </span>
              {openRow.message.frame ? (
                <span className="ui-asqc__chip" data-tone="frame">
                  {openRow.message.frame}
                </span>
              ) : null}
              {openRow.message.status === "failed" ? (
                <span className="ui-asqc__chip" data-tone="fail">
                  Failed
                </span>
              ) : null}
              {openRow.message.status === "waiting" ? (
                <span className="ui-asqc__chip" data-tone="wait">
                  Waiting
                </span>
              ) : null}
              {running && bars.some((bar) => bar.id === openRow.message.id && bar.open) ? (
                <span className="ui-asqc__chip" data-tone="run">
                  Running
                </span>
              ) : null}
            </div>
            <div className="ui-asqc__card-meta">
              {isTime(openRow.message.at) ? <span>{renderTime(openRow.message.at)}</span> : null}
              {replies.has(openRow.message.id) && isTime(openRow.message.at) ? (
                <span>
                  {renderTime(
                    Math.max(
                      0,
                      (replies.get(openRow.message.id)?.at ?? openRow.message.at) -
                        openRow.message.at,
                    ),
                  )}
                </span>
              ) : null}
            </div>
            <dl className="ui-asqc__card-stats">
              <div>
                <dt>Messages</dt>
                <dd>{clean.length}</dd>
              </div>
              <div>
                <dt>Run</dt>
                <dd>{renderTime(lastAt)}</dd>
              </div>
            </dl>
          </div>
        ) : (
          <p className="ui-asqc__card-text">Nothing selected.</p>
        )}
      </div>
    </section>
  );
}
