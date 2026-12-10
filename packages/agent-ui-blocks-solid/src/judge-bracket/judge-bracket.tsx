import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  onSettled,
  type Accessor,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/judge-bracket/judge-bracket.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

/** A caller-supplied icon is a node; it may land in several places at once, so each slot gets a copy. */
function iconNode(node: JSX.Element | undefined): JSX.Element | undefined {
  if (node === undefined || node === null || typeof node !== "object") return node;
  return node instanceof Node ? node.cloneNode(true) : node;
}

export interface Candidate {
  id: string;
  name: string;
  icon?: JSX.Element;
  meta?: string;
  output?: string;
}

export interface JudgeResult {
  winner: string;
  reason?: string;
  scores?: [number, number];
}

export interface JudgeBracketProps {
  candidates: Candidate[];
  results?: Record<string, JudgeResult>;
  comparing?: string;
  judge?: string;
  task?: string;
  onPick?: (winner: Candidate) => void;
  title?: string;
  className?: string;
}

const NO_RESULTS: Record<string, JudgeResult> = {};

const SLOT = 40;
const FIRST_GAP = 4;
const FIRST_HEIGHT = SLOT * 2 + FIRST_GAP;
const ROW_GAP = 16;
const COL_GAP = 28;
const FIRST_PITCH = FIRST_HEIGHT + ROW_GAP;
const MIN_COLUMN = 176;

function roundName(round: number, total: number): string {
  if (round === total - 1) return "Final";
  if (round === total - 2) return "Semifinal";
  if (round === total - 3) return "Quarterfinal";
  return `Round ${round + 1}`;
}

function matchKey(round: number, match: number): string {
  return `${round}:${match}`;
}

function roundSizes(count: number): number[] {
  const sizes: number[] = [];
  let size = Math.max(1, Math.ceil(count / 2));
  while (size >= 1) {
    sizes.push(size);
    if (size === 1) break;
    size = Math.ceil(size / 2);
  }
  return sizes;
}

function winnerOf(
  round: number,
  match: number,
  pair: [Candidate | undefined, Candidate | undefined] | undefined,
  results: Record<string, JudgeResult>,
  byId: Map<string, Candidate>,
): Candidate | undefined {
  if (!pair) return undefined;
  const [upper, lower] = pair;
  if (!upper || !lower) return round === 0 ? (upper ?? lower) : undefined;
  const result = results[matchKey(round, match)];
  if (!result) return undefined;
  return byId.get(result.winner) === upper
    ? upper
    : byId.get(result.winner) === lower
      ? lower
      : undefined;
}

interface Geometry {
  width: number;
  height: number;
  column: number;
  x: number[];
  top: number[][];
  heights: number[][];
  gap: number[][];
  center: number[][];
}

function layout(sizes: number[], width: number): Geometry {
  const rounds = sizes.length;
  const column = Math.max(0, (width - COL_GAP * (rounds - 1)) / Math.max(1, rounds));
  const x = sizes.map((_, round) => round * (column + COL_GAP));
  const top: number[][] = [];
  const heights: number[][] = [];
  const gap: number[][] = [];
  const center: number[][] = [];

  sizes.forEach((size, round) => {
    const roundTop: number[] = [];
    const roundHeight: number[] = [];
    const roundGap: number[] = [];
    const roundCenter: number[] = [];
    const prev = round > 0 ? center[round - 1] : undefined;
    const prevFirst = prev?.[0];
    const prevSecond = prev?.[1];
    const prevPitch =
      prevFirst !== undefined && prevSecond !== undefined ? prevSecond - prevFirst : FIRST_PITCH;
    for (let index = 0; index < size; index += 1) {
      if (round === 0) {
        const centerY = index * FIRST_PITCH + FIRST_HEIGHT / 2;
        roundTop.push(centerY - FIRST_HEIGHT / 2);
        roundHeight.push(FIRST_HEIGHT);
        roundGap.push(FIRST_GAP);
        roundCenter.push(centerY);
        continue;
      }
      const upper = prev?.[index * 2] ?? index * prevPitch * 2;
      const lower = prev?.[index * 2 + 1] ?? upper + prevPitch;
      roundTop.push(upper - SLOT / 2);
      roundHeight.push(lower - upper + SLOT);
      roundGap.push(lower - upper - SLOT);
      roundCenter.push((upper + lower) / 2);
    }
    top.push(roundTop);
    heights.push(roundHeight);
    gap.push(roundGap);
    center.push(roundCenter);
  });

  const firstCount = Math.max(1, sizes[0] ?? 1);
  return {
    width,
    height: firstCount * FIRST_HEIGHT + (firstCount - 1) * ROW_GAP,
    column,
    x,
    top,
    heights,
    gap,
    center,
  };
}

function num(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function edgePath(x0: number, y1: number, x1: number, y2: number): string {
  if (Math.abs(y2 - y1) < 0.5) return `M${num(x0)} ${num(y1)}H${num(x1)}`;
  const spine = (x0 + x1) / 2;
  const dir = y2 > y1 ? 1 : -1;
  const turn = Math.min(6, Math.abs(y2 - y1) / 2, (x1 - x0) / 2);
  return [
    `M${num(x0)} ${num(y1)}`,
    `H${num(spine - turn)}`,
    `Q${num(spine)} ${num(y1)} ${num(spine)} ${num(y1 + dir * turn)}`,
    `V${num(y2 - dir * turn)}`,
    `Q${num(spine)} ${num(y2)} ${num(spine + turn)} ${num(y2)}`,
    `H${num(x1)}`,
  ].join("");
}

function usePanelHeight(
  element: Accessor<HTMLElement | undefined>,
  key: Accessor<string | null>,
): Accessor<number | undefined> {
  const [height, setHeight] = createSignal<number>();
  createEffect(
    () => (key() === null ? undefined : element()),
    (node) => {
      if (!node) return;
      const measure = () => setHeight(() => node.getBoundingClientRect().height);
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      queueMicrotask(measure);
      return () => observer.disconnect();
    },
  );
  return height;
}

function useWidth(element: Accessor<HTMLElement | undefined>): Accessor<number> {
  const [width, setWidth] = createSignal(0);
  onSettled(() => {
    const node = element();
    if (!node) return undefined;
    const measure = () => setWidth(() => node.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  });
  return width;
}

interface Match {
  key: string;
  round: number;
  match: number;
  pair: [Candidate | undefined, Candidate | undefined];
  result?: JudgeResult;
  winner?: Candidate;
}

export function JudgeBracket(props: JudgeBracketProps) {
  let rootEl: HTMLDivElement | undefined;
  let panelEl: HTMLDivElement | undefined;
  const buttons = new Map<string, HTMLButtonElement>();
  const width = useWidth(() => rootEl);

  const candidates = (): Candidate[] => props.candidates;
  const results = (): Record<string, JudgeResult> => props.results ?? NO_RESULTS;

  const sizes = createMemo(() => roundSizes(candidates().length));
  const rounds = () => sizes().length;
  const geometry = createMemo(() => layout(sizes(), width()));
  const narrow = () => width() > 0 && geometry().column < MIN_COLUMN;

  const byId = createMemo(() => {
    const map = new Map<string, Candidate>();
    candidates().forEach((candidate) => map.set(candidate.id, candidate));
    return map;
  });

  const resolved = createMemo(() => {
    const table = new Map<string, [Candidate | undefined, Candidate | undefined]>();
    const list = candidates();
    const lookup = results();
    const ids = byId();
    sizes().forEach((size, round) => {
      for (let match = 0; match < size; match += 1) {
        const key = matchKey(round, match);
        if (round === 0) {
          table.set(key, [list[match * 2], list[match * 2 + 1]]);
          continue;
        }
        const upper = table.get(matchKey(round - 1, match * 2));
        const lower = table.get(matchKey(round - 1, match * 2 + 1));
        table.set(key, [
          winnerOf(round - 1, match * 2, upper, lookup, ids),
          winnerOf(round - 1, match * 2 + 1, lower, lookup, ids),
        ]);
      }
    });
    return table;
  });

  const matches = createMemo(() => {
    const list: Match[] = [];
    const lookup = results();
    const ids = byId();
    const table = resolved();
    sizes().forEach((size, round) => {
      for (let match = 0; match < size; match += 1) {
        const key = matchKey(round, match);
        const pair = table.get(key) ?? [undefined, undefined];
        const result = lookup[key];
        const winner =
          round === 0
            ? Boolean(pair[0]) !== Boolean(pair[1])
              ? (pair[0] ?? pair[1])
              : result
                ? result.winner === pair[0]?.id
                  ? pair[0]
                  : result.winner === pair[1]?.id
                    ? pair[1]
                    : undefined
                : undefined
            : winnerOf(round, match, pair, lookup, ids);
        list.push({ key, round, match, pair, result, winner });
      }
    });
    return list;
  });

  const champion = (): Candidate | undefined => matches().at(-1)?.winner;
  const decided = (): number => matches().filter((entry) => Boolean(entry.winner)).length;
  const undecidedRound = createMemo(() => {
    const list = matches();
    for (let round = 0; round < rounds(); round += 1) {
      if (list.some((entry) => entry.round === round && !entry.winner)) return round;
    }
    return -1;
  });

  const comparingKey = createMemo(() => {
    const key = props.comparing;
    if (!key) return undefined;
    const pair = resolved().get(key);
    if (!pair?.[0] || !pair[1]) return undefined;
    return results()[key] ? undefined : key;
  });
  const comparingMatch = (): Match | undefined =>
    props.comparing ? matches().find((entry) => entry.key === props.comparing) : undefined;

  const [open, setOpen] = createSignal<string | null>(null);
  const lastDecided = (): Match | undefined =>
    matches().reduce<Match | undefined>(
      (found, entry) => (entry.winner ? entry : found),
      undefined,
    );
  const shownMatch = (): Match | undefined => {
    const at = open();
    const opened = at ? matches().find((entry) => entry.key === at) : undefined;
    return (
      opened ??
      comparingMatch() ??
      (champion() ? matches().at(-1) : (lastDecided() ?? matches()[0]))
    );
  };

  const shownKey = (): string | null => shownMatch()?.key ?? null;
  const panelHeight = usePanelHeight(() => panelEl, shownKey);
  const shownPair = (): [Candidate | undefined, Candidate | undefined] =>
    shownMatch()?.pair ?? [undefined, undefined];
  const shownResult = (): JudgeResult | undefined => shownMatch()?.result;

  const lines = createMemo(() => {
    if (narrow()) return [];
    const geo = geometry();
    const list: Array<{ id: string; state: string; d: string; step?: number }> = [];
    const all = matches();
    for (const entry of all) {
      if (entry.round >= rounds() - 1) continue;
      const x0 = (geo.x[entry.round] ?? 0) + geo.column;
      const x1 = geo.x[entry.round + 1] ?? 0;
      const y2 = geo.center[entry.round]?.[entry.match] ?? 0;
      for (const side of [0, 1] as const) {
        const candidate = entry.pair[side];
        const y1 =
          (geo.top[entry.round]?.[entry.match] ?? 0) +
          (side === 0 ? SLOT / 2 : (geo.heights[entry.round]?.[entry.match] ?? 0) - SLOT / 2);
        const state = entry.result
          ? candidate && entry.result.winner === candidate.id
            ? "won"
            : "lost"
          : "open";
        list.push({ id: `${entry.key}-${side}`, state, d: edgePath(x0, y1, x1, y2) });
      }
    }
    const champ = champion();
    if (champ) {
      for (const entry of all) {
        if (entry.round >= rounds() - 1 || entry.winner?.id !== champ.id) continue;
        const side = entry.pair[0]?.id === champ.id ? 0 : 1;
        const x0 = (geo.x[entry.round] ?? 0) + geo.column;
        const x1 = geo.x[entry.round + 1] ?? 0;
        const y2 = geo.center[entry.round]?.[entry.match] ?? 0;
        const y1 =
          (geo.top[entry.round]?.[entry.match] ?? 0) +
          (side === 0 ? SLOT / 2 : (geo.heights[entry.round]?.[entry.match] ?? 0) - SLOT / 2);
        list.push({
          id: `${entry.key}:path`,
          state: "",
          d: edgePath(x0, y1, x1, y2),
          step: entry.round,
        });
      }
    }
    return list;
  });

  const focusKey = (key: string | undefined) => {
    if (key) buttons.get(key)?.focus();
  };

  const navigate = (event: KeyboardEvent & { currentTarget: HTMLButtonElement }, entry: Match) => {
    const round = entry.round;
    const index = entry.match;
    if (event.key === "Escape") {
      if (open()) {
        event.preventDefault();
        setOpen(() => null);
      }
      return;
    }
    if (narrow()) {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const rows = matches();
      const flat = rows.findIndex((row) => row.key === entry.key);
      if (flat < 0) return;
      const next = rows[flat + (event.key === "ArrowDown" ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      focusKey(next.key);
      return;
    }
    let key: string | undefined;
    if (event.key === "ArrowDown") key = matchKey(round, index + 1);
    else if (event.key === "ArrowUp") key = matchKey(round, index - 1);
    else if (event.key === "ArrowRight" && round + 1 < rounds()) {
      key = matchKey(round + 1, Math.floor(index / 2));
    } else if (event.key === "ArrowLeft" && round > 0) key = matchKey(round - 1, index * 2);
    if (!key || !buttons.has(key)) return;
    event.preventDefault();
    focusKey(key);
  };

  const toggle = (key: string) => {
    setOpen((current) => (current === key ? null : key));
  };

  const renderSlot = (entry: Accessor<Match>, side: 0 | 1) => {
    const candidate = () => entry().pair[side];
    const isWinner = () => {
      const who = candidate();
      const result = entry().result;
      return Boolean(result && who && result.winner === who.id);
    };
    const isLoser = () => {
      const who = candidate();
      const result = entry().result;
      return Boolean(result && who && result.winner !== who.id);
    };
    const isChamp = () => isWinner() && entry().round === rounds() - 1;
    const score = () => entry().result?.scores?.[side];
    return (
      <span
        class="ui-jbc__slot"
        data-side={side === 0 ? "a" : "b"}
        data-empty={candidate() ? undefined : ""}
        data-won={isWinner() ? "" : undefined}
        data-lost={isLoser() ? "" : undefined}
        data-champ={isChamp() ? "" : undefined}
        style={isChamp() ? withVars({ "--ui-jbc-rounds": rounds() }) : undefined}
      >
        <Show
          when={candidate()}
          fallback={
            entry().round === 0 && entry().winner ? (
              <span class="ui-jbc__bye">No opponent</span>
            ) : null
          }
        >
          {(who) => (
            <span class="ui-jbc__slot-in" data-arrive={entry().round > 0 ? "" : undefined}>
              <Show when={who().icon}>
                <span class="ui-jbc__tile">{iconNode(who().icon)}</span>
              </Show>
              <span class="ui-jbc__name" dir="auto" title={who().name}>
                {who().name}
              </span>
              <Show when={isChamp()}>
                <span class="ui-jbc__cup" aria-label="Winner">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="currentColor" />
                    <path
                      d="M7 6H4.5v1.5A3.5 3.5 0 0 0 8 11M17 6h2.5v1.5A3.5 3.5 0 0 1 16 11M12 14v4M8.5 20h7"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                    />
                  </svg>
                </span>
              </Show>
              <Show
                when={score() !== undefined && !narrow()}
                fallback={
                  <Show when={isWinner() && !isChamp() && !narrow()}>
                    <span class="ui-jbc__won" aria-hidden="true">
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                        <path
                          d="M5 14.5C5 14.5 6.5 14.5 8.5 18C8.5 18 14.06 8.83 19 7"
                          stroke="currentColor"
                          stroke-linecap="round"
                          stroke-linejoin="round"
                          stroke-width="3"
                        />
                      </svg>
                    </span>
                  </Show>
                }
              >
                <span class="ui-jbc__score">{(score() ?? 0).toFixed(1)}</span>
              </Show>
            </span>
          )}
        </Show>
      </span>
    );
  };

  const renderMatch = (entry: Accessor<Match>) => {
    const upper = () => entry().pair[0];
    const lower = () => entry().pair[1];
    const size = () => sizes()[entry().round] ?? 0;
    const name = () => roundName(entry().round, rounds());
    const heading = () => `${name()}${size() > 1 ? ` ${entry().match + 1}` : ""}`;
    const bye = () => upper() ?? lower();
    const label = () => {
      const live = comparingKey();
      return entry().round === 0 && Boolean(upper()) !== Boolean(lower())
        ? `${heading()}: ${bye()?.name ?? "to be decided"} moves on without an opponent`
        : `${heading()}: ${upper()?.name ?? "to be decided"} against ${
            lower()?.name ?? "to be decided"
          }${
            entry().winner
              ? `, ${entry().winner?.name} won`
              : live === entry().key
                ? ", being judged"
                : ""
          }`;
    };
    const style = (): JSX.CSSProperties => {
      if (narrow()) return withVars({ "--ui-jbc-gap": `${FIRST_GAP}px` });
      const geo = geometry();
      return withVars({
        left: `${num(geo.x[entry().round] ?? 0)}px`,
        top: `${num(geo.top[entry().round]?.[entry().match] ?? 0)}px`,
        width: `${num(geo.column)}px`,
        height: `${num(geo.heights[entry().round]?.[entry().match] ?? FIRST_HEIGHT)}px`,
        "--ui-jbc-gap": `${num(geo.gap[entry().round]?.[entry().match] ?? FIRST_GAP)}px`,
      });
    };
    onSettled(() => () => buttons.delete(entry().key));
    return (
      <Button
        unstyled
        ref={(element) => {
          buttons.set(entry().key, element);
        }}
        type="button"
        class={narrow() ? "ui-jbc__match ui-jbc__match--row" : "ui-jbc__match"}
        data-key={entry().key}
        data-live={comparingKey() === entry().key ? "" : undefined}
        data-dim={open() && open() !== entry().key ? "" : undefined}
        aria-pressed={shownKey() === entry().key ? "true" : "false"}
        aria-label={label()}
        disabled={!upper() && !lower()}
        style={style()}
        onClick={() => toggle(entry().key)}
        onKeyDown={(event) => navigate(event, entry())}
      >
        {renderSlot(entry, 0)}
        {renderSlot(entry, 1)}
      </Button>
    );
  };

  const roundIndexes = createMemo(() => sizes().map((_, round) => round));

  const renderList = (round: number) => (
    <div class="ui-jbc__list" data-on={round === undecidedRound() ? "" : undefined}>
      <span class="ui-jbc__list-name">{roundName(round, rounds())}</span>
      <For each={matches().filter((entry) => entry.round === round)} keyed={(entry) => entry.key}>
        {(entry) => renderMatch(entry)}
      </For>
    </div>
  );

  return (
    <div
      ref={(element) => {
        rootEl = element;
      }}
      class={cn("ui-jbc", props.className)}
      data-narrow={narrow() ? "" : undefined}
      data-picking={open() ? "" : undefined}
    >
      <header class="ui-jbc__head">
        <span class="ui-jbc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M2 3.5h3.5v9H2M5.5 8h3.5"
              stroke="currentColor"
              stroke-width="1.5"
              stroke-linecap="round"
              stroke-linejoin="round"
              opacity="0.45"
            />
            <rect x="9.5" y="5.6" width="5" height="4.8" rx="1.4" fill="currentColor" />
          </svg>
        </span>
        <span class="ui-jbc__title">{props.title ?? "Judge"}</span>
        <Show when={props.task}>
          {(task) => (
            <span class="ui-jbc__task" dir="auto" title={task()}>
              {task()}
            </span>
          )}
        </Show>
        <span
          class="ui-jbc__live"
          data-on={comparingKey() ? "" : undefined}
          aria-hidden={comparingKey() ? undefined : "true"}
        >
          <svg
            class="ui-jbc__spin"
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
          Judging
        </span>
        <span class="ui-jbc__sum" aria-live="polite">
          {champion()
            ? `${champion()?.name} wins`
            : undecidedRound() >= 0
              ? `${roundName(undecidedRound(), rounds())} · ${decided()}/${matches().length}`
              : `${decided()}/${matches().length}`}
        </span>
      </header>

      <div
        class="ui-jbc__bracket"
        role="group"
        aria-label={`${candidates().length} attempts${
          props.judge ? `, judged by ${props.judge}` : ""
        }`}
        style={narrow() ? undefined : { height: `${num(geometry().height)}px` }}
      >
        <Show
          when={narrow()}
          fallback={
            <>
              <div class="ui-jbc__rounds" aria-hidden="true">
                <For each={roundIndexes()} keyed={(round) => round}>
                  {(round) => (
                    <span
                      data-on={round() === undecidedRound() ? "" : undefined}
                      style={{
                        left: `${num(geometry().x[round()] ?? 0)}px`,
                        width: `${num(geometry().column)}px`,
                      }}
                    >
                      {roundName(round(), rounds())}
                    </span>
                  )}
                </For>
              </div>
              <svg
                class="ui-jbc__lines"
                width={width() ? num(geometry().width) : undefined}
                height={num(geometry().height)}
                aria-hidden="true"
              >
                <For each={lines()} keyed={(line) => line.id}>
                  {(line) =>
                    line().step !== undefined ? (
                      <path
                        class="ui-jbc__line ui-jbc__line--path"
                        d={line().d}
                        pathLength={1}
                        style={withVars({ "--ui-jbc-step": line().step ?? 0 })}
                      />
                    ) : (
                      <path class="ui-jbc__line" data-state={line().state} d={line().d} />
                    )
                  }
                </For>
              </svg>
              <For each={matches()} keyed={(entry) => entry.key}>
                {(entry) => renderMatch(entry)}
              </For>
            </>
          }
        >
          <For each={roundIndexes()}>{(round) => renderList(round)}</For>
        </Show>
      </div>

      <Show when={shownMatch()}>
        {(entry) => (
          <section
            class="ui-jbc__panel"
            aria-label="Match"
            aria-live="polite"
            style={
              panelHeight() !== undefined ? { height: `${num(panelHeight() ?? 0)}px` } : undefined
            }
          >
            <div
              class="ui-jbc__panel-in"
              ref={(element) => {
                panelEl = element;
              }}
            >
              <div class="ui-jbc__panel-head">
                <span class="ui-jbc__panel-name">{`${roundName(entry().round, rounds())}${
                  (sizes()[entry().round] ?? 0) > 1 ? ` ${entry().match + 1}` : ""
                }`}</span>
                <span class="ui-jbc__panel-meta">
                  {comparingMatch()?.key === entry().key
                    ? `${props.judge ?? "The judge"} is comparing…`
                    : entry().winner
                      ? props.judge
                        ? `Judged by ${props.judge}`
                        : "Judged"
                      : "Not judged yet"}
                </span>
              </div>
              <div class="ui-jbc__versus">
                {([0, 1] as const).map((side) => {
                  const candidate = () => shownPair()[side];
                  const isWinner = () => {
                    const who = candidate();
                    const result = shownResult();
                    return Boolean(result && who && result.winner === who.id);
                  };
                  const isLoser = () => {
                    const who = candidate();
                    const result = shownResult();
                    return Boolean(result && who && result.winner !== who.id);
                  };
                  const score = () => shownResult()?.scores?.[side];
                  return (
                    <div
                      class="ui-jbc__answer"
                      data-won={isWinner() ? "" : undefined}
                      data-lost={isLoser() ? "" : undefined}
                    >
                      <div class="ui-jbc__answer-head">
                        <Show when={candidate()?.icon}>
                          <span class="ui-jbc__tile">{iconNode(candidate()?.icon)}</span>
                        </Show>
                        <span class="ui-jbc__answer-name" dir="auto">
                          {candidate()?.name ?? "To be decided"}
                        </span>
                        <Show when={isWinner()}>
                          <span class="ui-jbc__badge">Winner</span>
                        </Show>
                        <Show when={score() !== undefined}>
                          <span class="ui-jbc__score">{(score() ?? 0).toFixed(1)}</span>
                        </Show>
                      </div>
                      <Show when={candidate()?.meta}>
                        <span class="ui-jbc__answer-meta">{candidate()?.meta}</span>
                      </Show>
                      <p
                        class="ui-jbc__output"
                        dir="auto"
                        tabindex={candidate()?.output ? 0 : undefined}
                        aria-label={
                          candidate()?.output ? `Answer of ${candidate()?.name}` : undefined
                        }
                      >
                        {candidate()?.output ??
                          (candidate()
                            ? "No output given."
                            : candidates().length
                              ? "Waits for the round before."
                              : "No attempts yet.")}
                      </p>
                    </div>
                  );
                })}
              </div>
              <Show when={shownResult()?.reason}>
                {(reason) => (
                  <p class="ui-jbc__reason" dir="auto">
                    {reason()}
                  </p>
                )}
              </Show>
              <Show when={props.onPick && champion() && shownKey() === matches().at(-1)?.key}>
                <div class="ui-jbc__actions">
                  <Button
                    unstyled
                    type="button"
                    class="ui-jbc__btn"
                    onClick={() => {
                      const winner = champion();
                      if (winner) props.onPick?.(winner);
                    }}
                  >
                    Use {champion()?.name}
                  </Button>
                </div>
              </Show>
            </div>
          </section>
        )}
      </Show>
    </div>
  );
}
