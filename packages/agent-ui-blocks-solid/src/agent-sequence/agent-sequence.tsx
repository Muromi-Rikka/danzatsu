import { For, Show, createEffect, createMemo, createSignal, onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatClock } from "@danzatsu/agent-ui-core/lib/scale";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-sequence/agent-sequence.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type SeqKind = "person" | "agent" | "tool";
export type SeqMessageKind = "call" | "reply";
export type SeqStatus = "failed" | "waiting";

export interface SeqParticipant {
  id: string;
  name: string;
  kind?: SeqKind;
  logo?: JSX.Element;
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

const BITS = [0, 1, 2, 3, 4, 5, 6, 7, 8];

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

export function AgentSequence(props: AgentSequenceProps) {
  const participants = () => props.participants;
  const messages = () => props.messages;
  const running = () => (props.running === undefined ? true : props.running);
  const renderTime = (ms: number) => (props.renderTime ?? defaultRenderTime)(ms);
  const timeText = (at: number | undefined): string => (isTime(at) ? renderTime(at) : "");

  const known = createMemo(() => {
    const seen = new Map<string, SeqParticipant>();
    for (const participant of participants())
      if (!seen.has(participant.id)) seen.set(participant.id, participant);
    return [...seen.values()];
  });

  const columns = createMemo(
    () => new Map(known().map((participant, index) => [participant.id, index])),
  );

  const colors = createMemo(() => {
    const map = new Map<string, string>();
    let agents = 0;
    for (const participant of known()) {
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
  });

  const colorOf = (id: string): string => colors().get(id) ?? "var(--ui-asqc-blue)";

  const clean = createMemo(() =>
    messages().filter((message) => columns().has(message.from) && columns().has(message.to)),
  );

  const replies = createMemo(() => {
    const map = new Map<string, SeqMessage>();
    for (const message of clean()) if (message.replyTo) map.set(message.replyTo, message);
    return map;
  });

  const count = createMemo(() => Math.max(1, known().length));

  const rows = createMemo(() => {
    const built: Row[] = [];
    let top = 0;
    clean().forEach((message, index) => {
      const from = columns().get(message.from) ?? 0;
      const to = columns().get(message.to) ?? 0;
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
  });

  const bodyHeight = createMemo(() =>
    Math.max(
      MIN_BODY,
      rows().reduce((sum, row) => sum + row.height, 0),
    ),
  );

  const hasAt = createMemo(() => clean().some((message) => isTime(message.at)));
  const gutter = createMemo(() =>
    props.times === false ? 0 : props.times === true ? 1 : clean().length === 0 || hasAt() ? 1 : 0,
  );
  const hours = createMemo(() =>
    clean().some((message) => isTime(message.at) && message.at >= HOUR),
  );
  const lastAt = createMemo(() =>
    clean().reduce((max, message) => (isTime(message.at) ? Math.max(max, message.at) : max), 0),
  );
  const failed = createMemo(() => clean().filter((message) => message.status === "failed").length);

  const working = createMemo(() => {
    const set = new Set<string>();
    for (const row of rows()) {
      if ((row.message.kind ?? "call") !== "call") continue;
      if (row.self) continue;
      if (replies().has(row.message.id)) continue;
      if (!running()) continue;
      set.add(row.message.to);
    }
    return set;
  });

  const bars = createMemo(() => {
    const list: { id: string; column: number; top: number; height: number; open: boolean }[] = [];
    for (const row of rows()) {
      if ((row.message.kind ?? "call") !== "call") continue;
      if (row.self) continue;
      const reply = replies().get(row.message.id);
      const replyRow = reply
        ? rows().find((candidate) => candidate.message.id === reply.id)
        : undefined;
      const start = row.top + 26;
      const end = replyRow ? replyRow.top + 26 : bodyHeight() - 6;
      list.push({
        id: row.message.id,
        column: row.to,
        top: start,
        height: Math.max(8, end - start),
        open: !replyRow && running(),
      });
    }
    return list;
  });

  const frames = createMemo(() => {
    const groups: { frame: string; first: Row; last: Row }[] = [];
    for (const row of rows()) {
      const frame = row.message.frame;
      if (!frame) continue;
      const last = groups.at(-1);
      if (last && last.frame === frame && last.last.index === row.index - 1) last.last = row;
      else groups.push({ frame, first: row, last: row });
    }
    return groups;
  });

  const [card, setCard] = createSignal<OpenCard | null>(null);
  const [focusRow, setFocusRow] = createSignal(0);
  const [drawn, setDrawn] = createSignal<string[]>([]);
  const [edges, setEdges] = createSignal({ start: false, end: false });

  let scrollerEl: HTMLDivElement | undefined;
  let listEl: HTMLOListElement | undefined;
  let cardEl: HTMLDivElement | undefined;
  const anchors = new Map<string, HTMLElement>();

  const fresh = createMemo(
    () =>
      new Set(
        clean()
          .filter((message) => !drawn().includes(message.id))
          .map((message) => message.id),
      ),
  );

  createEffect(
    () => ({ fresh: fresh(), ids: clean().map((message) => message.id) }),
    (input) => {
      if (input.fresh.size === 0) return undefined;
      const timer = window.setTimeout(() => setDrawn(() => input.ids), 1160);
      return () => window.clearTimeout(timer);
    },
  );

  const announce = createMemo(() => {
    const last = clean().at(-1);
    if (!last) return "";
    const from = known()[columns().get(last.from) ?? 0]?.name ?? last.from;
    const to = known()[columns().get(last.to) ?? 0]?.name ?? last.to;
    return `${from} to ${to}: ${last.label ?? ""}`;
  });

  const measureEdges = () => {
    const scroller = scrollerEl;
    if (!scroller) return;
    const start = scroller.scrollLeft > 1;
    const end = scroller.scrollLeft + scroller.clientWidth < scroller.scrollWidth - 1;
    setEdges((current) =>
      current.start === start && current.end === end ? current : { start, end },
    );
  };

  onSettled(() => {
    measureEdges();
    const scroller = scrollerEl;
    if (!scroller || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => measureEdges());
    observer.observe(scroller);
    return () => observer.disconnect();
  });

  const place = (current: OpenCard | null) => {
    const element = cardEl;
    const anchor = current ? anchors.get(`${current.kind}:${current.id}`) : null;
    if (!element || !anchor) return;
    const box = anchor.getBoundingClientRect();
    const frame = scrollerEl?.getBoundingClientRect();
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
    } else if (current?.kind === "participant") {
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
  };

  createEffect(
    () => card(),
    (current) => {
      const element = cardEl;
      if (!current || !element) return undefined;
      const anchor = anchors.get(`${current.kind}:${current.id}`);
      if (!anchor) return undefined;
      place(current);
      try {
        element.showPopover?.();
      } catch {
        /* jsdom or an already-open popover */
      }
      const onScroll = () => {
        const scroller = scrollerEl?.getBoundingClientRect();
        const box = anchor.getBoundingClientRect();
        if (scroller && (box.bottom < scroller.top || box.top > scroller.bottom)) {
          setCard(() => null);
          return;
        }
        place(current);
      };
      const scroller = scrollerEl;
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
    },
  );

  const toggleMessage = (row: Row) => {
    const current = card();
    const open = current?.kind === "message" && current.id === row.message.id;
    setCard(() => (open ? null : { kind: "message", id: row.message.id }));
    props.onSelect?.(open ? null : row.message);
  };

  const focusAt = (index: number) => {
    const list = rows();
    if (list.length === 0) return;
    const clamped = Math.max(0, Math.min(list.length - 1, index));
    setFocusRow(() => clamped);
    listEl
      ?.querySelector<HTMLElement>(`[data-seq-message="${list[clamped]?.message.id}"]`)
      ?.focus();
  };

  const onListKey = (event: KeyboardEvent & { currentTarget: HTMLOListElement }) => {
    if (event.defaultPrevented) return;
    const list = rows();
    if (list.length === 0) return;
    const key = event.key;
    if (key === "ArrowDown" || key === "ArrowUp") {
      event.preventDefault();
      focusAt(focusRow() + (key === "ArrowDown" ? 1 : -1));
      return;
    }
    if (key === "Home" || key === "End") {
      event.preventDefault();
      focusAt(key === "Home" ? 0 : list.length - 1);
      return;
    }
    if (key === "Enter" || key === " ") {
      const row = list[focusRow()];
      if (!row) return;
      event.preventDefault();
      toggleMessage(row);
    }
  };

  createEffect(
    () => [card(), props.onSelect] as const,
    ([current, onSelect]) => {
      if (!current) return undefined;
      const onKey = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        setCard(() => null);
        if (current.kind === "message") {
          onSelect?.(null);
          listEl?.querySelector<HTMLElement>(`[data-seq-message="${current.id}"]`)?.focus();
        } else {
          anchors.get(`participant:${current.id}`)?.focus();
        }
      };
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    },
  );

  const xOf = (column: number): string =>
    `calc(var(--ui-asqc-g) + (100% - var(--ui-asqc-g)) * ${(column + 0.5) / count()})`;
  const laneLeft = (column: number): string =>
    `calc(var(--ui-asqc-g) + (100% - var(--ui-asqc-g)) * ${column / count()})`;
  const laneWidth = (span: number): string => `calc((100% - var(--ui-asqc-g)) * ${span / count()})`;
  const chipMax = () => `calc(calc((100% - var(--ui-asqc-g)) * ${1 / count()}) - 6px)`;

  const heading = () => props.title ?? "Sequence";

  const openRow = createMemo(() => {
    const current = card();
    return current?.kind === "message"
      ? (rows().find((row) => row.message.id === current.id) ?? null)
      : null;
  });
  const openParticipant = createMemo(() => {
    const current = card();
    return current?.kind === "participant"
      ? (known().find((entry) => entry.id === current.id) ?? null)
      : null;
  });

  const messageName = (row: Row): string => {
    const from = known()[row.from]?.name ?? row.message.from;
    const to = known()[row.to]?.name ?? row.message.to;
    const words = [`${from} to ${to}`];
    if (row.message.label) words.push(row.message.label);
    if (row.message.kind === "reply") words.push("reply");
    if (row.message.status) words.push(row.message.status);
    if (isTime(row.message.at)) words.push(renderTime(row.message.at));
    return words.join(", ");
  };

  return (
    <section
      class={cn("ui-asqc", props.className)}
      aria-label={heading()}
      data-hours={hours() ? "" : undefined}
      style={withVars({
        "--ui-asqc-n": String(count()),
        "--ui-asqc-gw": String(gutter()),
      })}
    >
      <div class="ui-asqc__bar">
        <p class="ui-asqc__title" dir="auto" title={heading()}>
          {heading()}
        </p>
        <p class="ui-asqc__sum">
          <Show when={working().size > 0}>
            <span class="ui-asqc__sum-run">{working().size} working</span>
          </Show>
          <Show when={failed() > 0}>
            <span class="ui-asqc__sum-fail">{failed()} failed</span>
          </Show>
          <span>{clean().length} messages</span>
          <Show when={clean().length > 0}>
            <span>{renderTime(lastAt())}</span>
          </Show>
        </p>
      </div>

      <div
        class="ui-asqc__scroll"
        ref={(element) => {
          scrollerEl = element;
        }}
        data-more-start={edges().start ? "" : undefined}
        data-more-end={edges().end ? "" : undefined}
        onScroll={measureEdges}
      >
        <div class="ui-asqc__canvas">
          <div class="ui-asqc__heads">
            <For each={known()} keyed={(participant) => participant.id}>
              {(participant, index) => (
                <Button
                  unstyled
                  type="button"
                  class="ui-asqc__head-chip"
                  data-kind={participant().kind ?? "agent"}
                  data-open={
                    card()?.kind === "participant" && card()?.id === participant().id
                      ? ""
                      : undefined
                  }
                  aria-haspopup="dialog"
                  aria-expanded={
                    card()?.kind === "participant" && card()?.id === participant().id
                      ? "true"
                      : "false"
                  }
                  title={participant().name}
                  ref={(node) => {
                    anchors.set(`participant:${participant().id}`, node);
                  }}
                  style={withVars({
                    left: xOf(index()),
                    "max-width": chipMax(),
                    "--ui-asqc-c": colorOf(participant().id),
                  })}
                  onClick={() =>
                    setCard((current) =>
                      current?.kind === "participant" && current.id === participant().id
                        ? null
                        : { kind: "participant", id: participant().id },
                    )
                  }
                >
                  <Show
                    when={participant().logo}
                    fallback={
                      <span
                        class="ui-asqc__mark"
                        data-person={(participant().kind ?? "agent") === "person" ? "" : undefined}
                        data-busy={
                          running() &&
                          (participant().kind ?? "agent") === "agent" &&
                          working().has(participant().id)
                            ? ""
                            : undefined
                        }
                      >
                        <For each={BITS}>
                          {(bit) => (
                            <i
                              data-on={bitsOf(participant().id)[bit] ? "" : undefined}
                              style={{
                                "animation-delay": `${((bit % 3) + Math.floor(bit / 3)) * 120}ms`,
                              }}
                            />
                          )}
                        </For>
                      </span>
                    }
                  >
                    {(logo) => <span class="ui-asqc__logo">{logo()}</span>}
                  </Show>
                  <span class="ui-asqc__name" dir="auto">
                    {participant().name}
                  </span>
                </Button>
              )}
            </For>
          </div>

          <div class="ui-asqc__body" style={{ height: `${bodyHeight()}px` }}>
            <For each={known()} keyed={(participant) => participant.id}>
              {(participant, index) => (
                <i
                  class="ui-asqc__life"
                  aria-hidden="true"
                  style={{
                    left: xOf(index()),
                    top: "-8px",
                    height: `${bodyHeight() + 8}px`,
                  }}
                />
              )}
            </For>

            <For each={frames()} keyed={(group) => `frame-${group.first.message.id}`}>
              {(group) => {
                const top = () => group().first.top - 4;
                const height = () => group().last.top + group().last.height + 4 - top();
                return (
                  <div
                    class="ui-asqc__frame"
                    aria-hidden="true"
                    style={{
                      left: laneLeft(group().first.start),
                      width: laneWidth(group().first.end - group().first.start + 1),
                      top: `${top()}px`,
                      height: `${height()}px`,
                    }}
                  >
                    <b>{group().frame}</b>
                  </div>
                );
              }}
            </For>

            <For each={bars()} keyed={(bar) => `bar-${bar.id}`}>
              {(bar) => (
                <i
                  class="ui-asqc__busy"
                  aria-hidden="true"
                  data-open={bar().open ? "" : undefined}
                  data-fresh={fresh().has(bar().id) ? "" : undefined}
                  style={withVars({
                    left: `calc(${xOf(bar().column)} - 3px)`,
                    top: `${bar().top}px`,
                    height: `${bar().height}px`,
                    "--ui-asqc-c": colorOf(
                      rows().find((row) => row.message.id === bar().id)?.message.to ?? "",
                    ),
                  })}
                />
              )}
            </For>

            <ol
              class="ui-asqc__list"
              ref={(element) => {
                listEl = element;
              }}
              onKeyDown={onListKey}
              aria-label="Messages"
            >
              <For each={rows()} keyed={(row) => row.message.id}>
                {(row) => {
                  const open = () => card()?.kind === "message" && card()?.id === row().message.id;
                  const tag = () => (
                    <span class="ui-asqc__tag" title={row().message.label ?? undefined}>
                      {row().message.label ?? ""}
                    </span>
                  );
                  onSettled(() => () => {
                    anchors.delete(`message:${row().message.id}`);
                  });
                  return (
                    <li
                      class="ui-asqc__msg"
                      data-seq-message={row().message.id}
                      data-kind={row().message.kind ?? "call"}
                      data-reply={(row().message.kind ?? "call") === "reply" ? "" : undefined}
                      data-self={row().self ? "" : undefined}
                      data-state={row().message.status}
                      data-open={open() ? "" : undefined}
                      data-dim={card()?.kind === "message" && !open() ? "" : undefined}
                      aria-label={messageName(row())}
                      tabindex={row().index === focusRow() ? 0 : -1}
                      ref={(node) => {
                        anchors.set(`message:${row().message.id}`, node);
                      }}
                      style={withVars({
                        top: `${row().top}px`,
                        "--ui-asqc-c": row().color,
                      })}
                      onClick={() => toggleMessage(row())}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        toggleMessage(row());
                      }}
                      onFocusIn={() => setFocusRow(() => row().index)}
                    >
                      <Show when={gutter()}>
                        <span class="ui-asqc__time">{timeText(row().message.at)}</span>
                      </Show>

                      <Show
                        when={row().self}
                        fallback={
                          <>
                            <div
                              class="ui-asqc__arrow"
                              data-left={row().to < row().from ? "" : undefined}
                              aria-hidden="true"
                              style={{
                                left: xOf(Math.min(row().from, row().to)),
                                width: `calc((100% - var(--ui-asqc-g)) * ${Math.abs(row().to - row().from) / count()})`,
                              }}
                            >
                              <i class="ui-asqc__line" />
                              <Show
                                when={row().message.status === "failed"}
                                fallback={
                                  <svg
                                    class="ui-asqc__head"
                                    width="8"
                                    height="10"
                                    viewBox="0 0 8 10"
                                    aria-hidden="true"
                                  >
                                    <path d="M0 0 8 5 0 10Z" fill="currentColor" />
                                  </svg>
                                }
                              >
                                <svg
                                  class="ui-asqc__head"
                                  data-cross=""
                                  width="8"
                                  height="8"
                                  viewBox="0 0 8 8"
                                  aria-hidden="true"
                                >
                                  <path d="M1 1 7 7M7 1 1 7" />
                                </svg>
                              </Show>
                              <i class="ui-asqc__tip" />
                            </div>
                            <div
                              class="ui-asqc__label"
                              style={{
                                left: xOf(Math.min(row().from, row().to)),
                                width: `calc((100% - var(--ui-asqc-g)) * ${Math.abs(row().to - row().from) / count()})`,
                              }}
                            >
                              {tag()}
                            </div>
                          </>
                        }
                      >
                        <>
                          <svg
                            class="ui-asqc__loop"
                            aria-hidden="true"
                            width="22"
                            height="34"
                            viewBox="0 0 22 34"
                            fill="none"
                            style={{
                              left:
                                row().from >= count() - 1
                                  ? `calc(${xOf(row().from)} - 22px)`
                                  : xOf(row().from),
                            }}
                          >
                            <path
                              d={
                                row().from >= count() - 1
                                  ? "M22 2H6Q0 2 0 10V24Q0 32 6 32H20"
                                  : "M0 2H16Q22 2 22 10V24Q22 32 16 32H2"
                              }
                            />
                            <path
                              class="ui-asqc__loop-head"
                              d={row().from >= count() - 1 ? "M22 2 16 -2 16 6Z" : "M0 2 6 -2 6 6Z"}
                            />
                          </svg>
                          <div
                            class="ui-asqc__label ui-asqc__label--self"
                            data-left={row().from >= count() - 1 ? "" : undefined}
                            style={{
                              left:
                                row().from >= count() - 1
                                  ? `calc(${xOf(row().from)} - 34px)`
                                  : `calc(${xOf(row().from)} + 34px)`,
                              width: "min(240px, 45%)",
                            }}
                          >
                            {tag()}
                          </div>
                        </>
                      </Show>
                    </li>
                  );
                }}
              </For>
            </ol>

            <Show when={rows().length === 0}>
              <p class="ui-asqc__empty">No messages yet</p>
            </Show>
          </div>
        </div>
      </div>

      <span class="ui-asqc__sr" aria-live="polite">
        {announce()}
      </span>

      <div
        class="ui-asqc__card"
        ref={(element) => {
          cardEl = element;
        }}
        popover="manual"
        role="dialog"
        aria-label={
          openParticipant()
            ? openParticipant()!.name
            : openRow()
              ? messageName(openRow()!)
              : "Details"
        }
        style={openRow() ? withVars({ "--ui-asqc-c": openRow()!.color }) : undefined}
      >
        <Show
          when={openParticipant()}
          keyed
          fallback={
            <Show
              when={openRow()}
              keyed
              fallback={<p class="ui-asqc__card-text">Nothing selected.</p>}
            >
              {(row) => (
                <div class="ui-asqc__card-msg">
                  <div class="ui-asqc__card-top">
                    <span class="ui-asqc__card-route">
                      <span class="ui-asqc__card-who">{known()[row.from]?.name}</span>
                      <span class="ui-asqc__card-to" aria-hidden="true">
                        →
                      </span>
                      <span class="ui-asqc__card-who">{known()[row.to]?.name}</span>
                    </span>
                    <Button
                      unstyled
                      type="button"
                      class="ui-asqc__card-close"
                      aria-label="Close"
                      onClick={() => setCard(() => null)}
                    >
                      <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                        <path
                          d="M1 1 9 9M9 1 1 9"
                          stroke="currentColor"
                          stroke-width="1.25"
                          stroke-linecap="round"
                        />
                      </svg>
                    </Button>
                  </div>
                  <Show when={row.message.label}>
                    {(label) => <p class="ui-asqc__card-label">{label()}</p>}
                  </Show>
                  <Show when={row.message.detail}>
                    {(detail) => <pre class="ui-asqc__card-detail">{detail()}</pre>}
                  </Show>
                  <div class="ui-asqc__card-tags">
                    <span class="ui-asqc__chip" data-tone="msg">
                      {row.message.kind ?? "call"}
                    </span>
                    <Show when={row.message.frame}>
                      {(frame) => (
                        <span class="ui-asqc__chip" data-tone="frame">
                          {frame()}
                        </span>
                      )}
                    </Show>
                    <Show when={row.message.status === "failed"}>
                      <span class="ui-asqc__chip" data-tone="fail">
                        Failed
                      </span>
                    </Show>
                    <Show when={row.message.status === "waiting"}>
                      <span class="ui-asqc__chip" data-tone="wait">
                        Waiting
                      </span>
                    </Show>
                    <Show
                      when={
                        running() && bars().some((bar) => bar.id === row.message.id && bar.open)
                      }
                    >
                      <span class="ui-asqc__chip" data-tone="run">
                        Running
                      </span>
                    </Show>
                  </div>
                  <div class="ui-asqc__card-meta">
                    <Show when={isTime(row.message.at)}>
                      <span>{renderTime(row.message.at ?? 0)}</span>
                    </Show>
                    <Show when={replies().has(row.message.id) && isTime(row.message.at)}>
                      <span>
                        {renderTime(
                          Math.max(
                            0,
                            (replies().get(row.message.id)?.at ?? row.message.at ?? 0) -
                              (row.message.at ?? 0),
                          ),
                        )}
                      </span>
                    </Show>
                  </div>
                  <dl class="ui-asqc__card-stats">
                    <div>
                      <dt>Messages</dt>
                      <dd>{clean().length}</dd>
                    </div>
                    <div>
                      <dt>Run</dt>
                      <dd>{renderTime(lastAt())}</dd>
                    </div>
                  </dl>
                </div>
              )}
            </Show>
          }
        >
          {(participant) => (
            <div class="ui-asqc__card-msg">
              <div class="ui-asqc__card-top">
                <span class="ui-asqc__card-name">{participant.name}</span>
                <Button
                  unstyled
                  type="button"
                  class="ui-asqc__card-close"
                  aria-label="Close"
                  onClick={() => setCard(() => null)}
                >
                  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                    <path
                      d="M1 1 9 9M9 1 1 9"
                      stroke="currentColor"
                      stroke-width="1.25"
                      stroke-linecap="round"
                    />
                  </svg>
                </Button>
              </div>
              <div class="ui-asqc__card-tags">
                <span class="ui-asqc__chip">{participant.kind ?? "agent"}</span>
                <Show when={participant.model}>
                  {(model) => <span class="ui-asqc__chip">{model()}</span>}
                </Show>
              </div>
              <Show when={participant.description}>
                {(description) => <p class="ui-asqc__card-text">{description()}</p>}
              </Show>
              <Show when={working().has(participant.id)}>
                <div class="ui-asqc__card-meta">
                  <span>Working now</span>
                </div>
              </Show>
            </div>
          )}
        </Show>
      </div>
    </section>
  );
}
