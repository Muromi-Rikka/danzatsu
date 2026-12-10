"use client";

import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/judge-bracket/judge-bracket.css";
import { Button } from "@danzatsu/agent-ui/button";

export interface Candidate {
  id: string;
  name: string;
  icon?: ReactNode;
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

function useMeasuredHeight(
  ref: RefObject<HTMLElement | null>,
  key: string | null,
): number | undefined {
  const [height, setHeight] = useState<number>();
  useLayoutEffect(() => {
    if (key === null) return;
    const element = ref.current;
    if (!element) return;
    const measure = () => setHeight(element.getBoundingClientRect().height);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, key]);
  return height;
}

function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(element.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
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

export function JudgeBracket({
  candidates,
  results = NO_RESULTS,
  comparing,
  judge,
  task,
  onPick,
  title = "Judge",
  className,
}: JudgeBracketProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const width = useWidth(rootRef);

  const sizes = useMemo(() => roundSizes(candidates.length), [candidates.length]);
  const rounds = sizes.length;
  const geometry = useMemo(() => layout(sizes, width), [sizes, width]);
  const narrow = width > 0 && geometry.column < MIN_COLUMN;

  const byId = useMemo(() => {
    const map = new Map<string, Candidate>();
    candidates.forEach((candidate) => map.set(candidate.id, candidate));
    return map;
  }, [candidates]);

  const resolved = useMemo(() => {
    const table = new Map<string, [Candidate | undefined, Candidate | undefined]>();
    sizes.forEach((size, round) => {
      for (let match = 0; match < size; match += 1) {
        const key = matchKey(round, match);
        if (round === 0) {
          table.set(key, [candidates[match * 2], candidates[match * 2 + 1]]);
          continue;
        }
        const upper = table.get(matchKey(round - 1, match * 2));
        const lower = table.get(matchKey(round - 1, match * 2 + 1));
        table.set(key, [
          winnerOf(round - 1, match * 2, upper, results, byId),
          winnerOf(round - 1, match * 2 + 1, lower, results, byId),
        ]);
      }
    });
    return table;
  }, [byId, candidates, sizes, results]);

  const matches = useMemo(() => {
    const list: Match[] = [];
    sizes.forEach((size, round) => {
      for (let match = 0; match < size; match += 1) {
        const key = matchKey(round, match);
        const pair = resolved.get(key) ?? [undefined, undefined];
        const result = results[key];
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
            : winnerOf(round, match, pair, results, byId);
        list.push({ key, round, match, pair, result, winner });
      }
    });
    return list;
  }, [byId, resolved, sizes, results]);

  const champion = matches[matches.length - 1]?.winner;
  const decided = matches.filter((entry) => Boolean(entry.winner)).length;
  const undecidedRound = useMemo(() => {
    for (let round = 0; round < rounds; round += 1) {
      if (matches.some((entry) => entry.round === round && !entry.winner)) return round;
    }
    return -1;
  }, [matches, rounds]);

  const comparingKey =
    comparing && resolved.get(comparing)?.[0] && resolved.get(comparing)?.[1] && !results[comparing]
      ? comparing
      : undefined;
  const comparingMatch = comparing ? matches.find((entry) => entry.key === comparing) : undefined;

  const [open, setOpen] = useState<string | null>(null);
  const lastDecided = matches.reduce<Match | undefined>(
    (found, entry) => (entry.winner ? entry : found),
    undefined,
  );
  const shownMatch =
    (open ? matches.find((entry) => entry.key === open) : undefined) ??
    comparingMatch ??
    (champion ? matches[matches.length - 1] : (lastDecided ?? matches[0]));

  const shownKey = shownMatch?.key ?? null;
  const panelHeight = useMeasuredHeight(panelRef, shownKey);
  const shownPair = shownMatch?.pair ?? [undefined, undefined];
  const shownResult = shownMatch?.result;

  const lines = useMemo(() => {
    if (narrow) return [];
    const list: Array<{ id: string; state: string; d: string; step?: number }> = [];
    for (const entry of matches) {
      if (entry.round >= rounds - 1) continue;
      const x0 = (geometry.x[entry.round] ?? 0) + geometry.column;
      const x1 = geometry.x[entry.round + 1] ?? 0;
      const y2 = geometry.center[entry.round]?.[entry.match] ?? 0;
      for (const side of [0, 1] as const) {
        const candidate = entry.pair[side];
        const y1 =
          (geometry.top[entry.round]?.[entry.match] ?? 0) +
          (side === 0 ? SLOT / 2 : (geometry.heights[entry.round]?.[entry.match] ?? 0) - SLOT / 2);
        const state = entry.result
          ? candidate && entry.result.winner === candidate.id
            ? "won"
            : "lost"
          : "open";
        list.push({ id: `${entry.key}-${side}`, state, d: edgePath(x0, y1, x1, y2) });
      }
    }
    if (champion) {
      for (const entry of matches) {
        if (entry.round >= rounds - 1 || entry.winner?.id !== champion.id) continue;
        const side = entry.pair[0]?.id === champion.id ? 0 : 1;
        const x0 = (geometry.x[entry.round] ?? 0) + geometry.column;
        const x1 = geometry.x[entry.round + 1] ?? 0;
        const y2 = geometry.center[entry.round]?.[entry.match] ?? 0;
        const y1 =
          (geometry.top[entry.round]?.[entry.match] ?? 0) +
          (side === 0 ? SLOT / 2 : (geometry.heights[entry.round]?.[entry.match] ?? 0) - SLOT / 2);
        list.push({
          id: `${entry.key}:path`,
          state: "",
          d: edgePath(x0, y1, x1, y2),
          step: entry.round,
        });
      }
    }
    return list;
  }, [champion, geometry, matches, narrow, rounds]);

  const focusKey = useCallback((key: string | undefined) => {
    if (key) buttons.current.get(key)?.focus();
  }, []);

  const navigate = (event: KeyboardEvent<HTMLButtonElement>, entry: Match, flat: number) => {
    const round = entry.round;
    const index = entry.match;
    if (event.key === "Escape") {
      if (open) {
        event.preventDefault();
        setOpen(null);
      }
      return;
    }
    if (narrow) {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      const next = matches[flat + (event.key === "ArrowDown" ? 1 : -1)];
      if (!next) return;
      event.preventDefault();
      focusKey(next.key);
      return;
    }
    let key: string | undefined;
    if (event.key === "ArrowDown") key = matchKey(round, index + 1);
    else if (event.key === "ArrowUp") key = matchKey(round, index - 1);
    else if (event.key === "ArrowRight" && round + 1 < rounds) {
      key = matchKey(round + 1, Math.floor(index / 2));
    } else if (event.key === "ArrowLeft" && round > 0) key = matchKey(round - 1, index * 2);
    if (!key || !buttons.current.has(key)) return;
    event.preventDefault();
    focusKey(key);
  };

  const toggle = (key: string) => {
    setOpen((current) => (current === key ? null : key));
  };

  const renderSlot = (entry: Match, side: 0 | 1) => {
    const candidate = entry.pair[side];
    const isWinner = Boolean(entry.result && candidate && entry.result.winner === candidate.id);
    const isLoser = Boolean(entry.result && candidate && entry.result.winner !== candidate.id);
    const isChamp = isWinner && entry.round === rounds - 1;
    const score = entry.result?.scores?.[side];
    return (
      <span
        className="ui-jbc__slot"
        data-side={side === 0 ? "a" : "b"}
        data-empty={candidate ? undefined : ""}
        data-won={isWinner ? "" : undefined}
        data-lost={isLoser ? "" : undefined}
        data-champ={isChamp ? "" : undefined}
        style={isChamp ? withVars({ "--ui-jbc-rounds": rounds }) : undefined}
      >
        {candidate ? (
          <span className="ui-jbc__slot-in" data-arrive={entry.round > 0 ? "" : undefined}>
            {candidate.icon ? <span className="ui-jbc__tile">{candidate.icon}</span> : null}
            <span className="ui-jbc__name" dir="auto" title={candidate.name}>
              {candidate.name}
            </span>
            {isChamp ? (
              <span className="ui-jbc__cup" aria-label="Winner">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M7 4h10v5a5 5 0 0 1-10 0V4Z" fill="currentColor" />
                  <path
                    d="M7 6H4.5v1.5A3.5 3.5 0 0 0 8 11M17 6h2.5v1.5A3.5 3.5 0 0 1 16 11M12 14v4M8.5 20h7"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            ) : null}
            {score !== undefined && !narrow ? (
              <span className="ui-jbc__score">{score.toFixed(1)}</span>
            ) : isWinner && !isChamp && !narrow ? (
              <span className="ui-jbc__won" aria-hidden="true">
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none">
                  <path
                    d="M5 14.5C5 14.5 6.5 14.5 8.5 18C8.5 18 14.06 8.83 19 7"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="3"
                  />
                </svg>
              </span>
            ) : null}
          </span>
        ) : entry.round === 0 && entry.winner ? (
          <span className="ui-jbc__bye">No opponent</span>
        ) : null}
      </span>
    );
  };

  const renderMatch = (entry: Match, flat: number) => {
    const [upper, lower] = entry.pair;
    const size = sizes[entry.round] ?? 0;
    const name = roundName(entry.round, rounds);
    const heading = `${name}${size > 1 ? ` ${entry.match + 1}` : ""}`;
    const bye = upper ?? lower;
    const label =
      entry.round === 0 && Boolean(upper) !== Boolean(lower)
        ? `${heading}: ${bye?.name ?? "to be decided"} moves on without an opponent`
        : `${heading}: ${upper?.name ?? "to be decided"} against ${lower?.name ?? "to be decided"}${
            entry.winner
              ? `, ${entry.winner.name} won`
              : comparingKey === entry.key
                ? ", being judged"
                : ""
          }`;
    const style: CSSProperties = narrow
      ? withVars({ "--ui-jbc-gap": `${FIRST_GAP}px` })
      : withVars({
          left: `${num(geometry.x[entry.round] ?? 0)}px`,
          top: `${num(geometry.top[entry.round]?.[entry.match] ?? 0)}px`,
          width: `${num(geometry.column)}px`,
          height: `${num(geometry.heights[entry.round]?.[entry.match] ?? FIRST_HEIGHT)}px`,
          "--ui-jbc-gap": `${num(geometry.gap[entry.round]?.[entry.match] ?? FIRST_GAP)}px`,
        });
    return (
      <Button
        unstyled
        key={entry.key}
        ref={(element) => {
          if (element) buttons.current.set(entry.key, element);
          else buttons.current.delete(entry.key);
        }}
        type="button"
        className={narrow ? "ui-jbc__match ui-jbc__match--row" : "ui-jbc__match"}
        data-key={entry.key}
        data-live={comparingKey === entry.key ? "" : undefined}
        data-dim={open && open !== entry.key ? "" : undefined}
        aria-pressed={shownKey === entry.key}
        aria-label={label}
        disabled={!upper && !lower}
        style={style}
        onClick={() => toggle(entry.key)}
        onKeyDown={(event) => navigate(event, entry, flat)}
      >
        {renderSlot(entry, 0)}
        {renderSlot(entry, 1)}
      </Button>
    );
  };

  let flat = 0;
  const renderList = (round: number) => (
    <div
      className="ui-jbc__list"
      key={matchKey(round, 0)}
      data-on={round === undecidedRound ? "" : undefined}
    >
      <span className="ui-jbc__list-name">{roundName(round, rounds)}</span>
      {matches
        .filter((entry) => entry.round === round)
        .map((entry) => renderMatch(entry, (flat += 1) - 1))}
    </div>
  );

  return (
    <div
      ref={rootRef}
      className={cn("ui-jbc", className)}
      data-narrow={narrow ? "" : undefined}
      data-picking={open ? "" : undefined}
    >
      <header className="ui-jbc__head">
        <span className="ui-jbc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M2 3.5h3.5v9H2M5.5 8h3.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.45"
            />
            <rect x="9.5" y="5.6" width="5" height="4.8" rx="1.4" fill="currentColor" />
          </svg>
        </span>
        <span className="ui-jbc__title">{title}</span>
        {task ? (
          <span className="ui-jbc__task" dir="auto" title={task}>
            {task}
          </span>
        ) : null}
        <span
          className="ui-jbc__live"
          data-on={comparingKey ? "" : undefined}
          aria-hidden={comparingKey ? undefined : true}
        >
          <svg
            className="ui-jbc__spin"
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
          Judging
        </span>
        <span className="ui-jbc__sum" aria-live="polite">
          {champion
            ? `${champion.name} wins`
            : undecidedRound >= 0
              ? `${roundName(undecidedRound, rounds)} · ${decided}/${matches.length}`
              : `${decided}/${matches.length}`}
        </span>
      </header>

      <div
        className="ui-jbc__bracket"
        role="group"
        aria-label={`${candidates.length} attempts${judge ? `, judged by ${judge}` : ""}`}
        style={narrow ? undefined : { height: `${num(geometry.height)}px` }}
      >
        {narrow ? (
          sizes.map((_, round) => renderList(round))
        ) : (
          <>
            <div className="ui-jbc__rounds" aria-hidden="true">
              {sizes.map((_, round) => (
                <span
                  key={matchKey(round, 0)}
                  data-on={round === undecidedRound ? "" : undefined}
                  style={{
                    left: `${num(geometry.x[round] ?? 0)}px`,
                    width: `${num(geometry.column)}px`,
                  }}
                >
                  {roundName(round, rounds)}
                </span>
              ))}
            </div>
            <svg
              className="ui-jbc__lines"
              width={width ? num(geometry.width) : undefined}
              height={num(geometry.height)}
              aria-hidden="true"
            >
              {lines.map((line) =>
                line.step !== undefined ? (
                  <path
                    key={line.id}
                    className="ui-jbc__line ui-jbc__line--path"
                    d={line.d}
                    pathLength={1}
                    style={withVars({ "--ui-jbc-step": line.step })}
                  />
                ) : (
                  <path key={line.id} className="ui-jbc__line" data-state={line.state} d={line.d} />
                ),
              )}
            </svg>
            {matches.map((entry) => renderMatch(entry, -1))}
          </>
        )}
      </div>

      {shownMatch ? (
        <section
          className="ui-jbc__panel"
          aria-label="Match"
          aria-live="polite"
          style={panelHeight !== undefined ? { height: `${num(panelHeight)}px` } : undefined}
        >
          <div className="ui-jbc__panel-in" ref={panelRef}>
            <div className="ui-jbc__panel-head">
              <span className="ui-jbc__panel-name">{`${roundName(shownMatch.round, rounds)}${
                (sizes[shownMatch.round] ?? 0) > 1 ? ` ${shownMatch.match + 1}` : ""
              }`}</span>
              <span className="ui-jbc__panel-meta">
                {comparingMatch === shownMatch
                  ? `${judge ?? "The judge"} is comparing…`
                  : shownMatch.winner
                    ? judge
                      ? `Judged by ${judge}`
                      : "Judged"
                    : "Not judged yet"}
              </span>
            </div>
            <div className="ui-jbc__versus">
              {([0, 1] as const).map((side) => {
                const candidate = shownPair[side];
                const isWinner = Boolean(
                  shownResult && candidate && shownResult.winner === candidate.id,
                );
                const isLoser = Boolean(
                  shownResult && candidate && shownResult.winner !== candidate.id,
                );
                const score = shownResult?.scores?.[side];
                return (
                  <div
                    className="ui-jbc__answer"
                    key={side === 0 ? "a" : "b"}
                    data-won={isWinner ? "" : undefined}
                    data-lost={isLoser ? "" : undefined}
                  >
                    <div className="ui-jbc__answer-head">
                      {candidate?.icon ? (
                        <span className="ui-jbc__tile">{candidate.icon}</span>
                      ) : null}
                      <span className="ui-jbc__answer-name" dir="auto">
                        {candidate?.name ?? "To be decided"}
                      </span>
                      {isWinner ? <span className="ui-jbc__badge">Winner</span> : null}
                      {score !== undefined ? (
                        <span className="ui-jbc__score">{score.toFixed(1)}</span>
                      ) : null}
                    </div>
                    {candidate?.meta ? (
                      <span className="ui-jbc__answer-meta">{candidate.meta}</span>
                    ) : null}
                    <p
                      className="ui-jbc__output"
                      dir="auto"
                      tabIndex={candidate?.output ? 0 : undefined}
                      aria-label={candidate?.output ? `Answer of ${candidate.name}` : undefined}
                    >
                      {candidate?.output ??
                        (candidate
                          ? "No output given."
                          : candidates.length
                            ? "Waits for the round before."
                            : "No attempts yet.")}
                    </p>
                  </div>
                );
              })}
            </div>
            {shownResult?.reason ? (
              <p className="ui-jbc__reason" dir="auto">
                {shownResult.reason}
              </p>
            ) : null}
            {onPick && champion && shownMatch === matches[matches.length - 1] ? (
              <div className="ui-jbc__actions">
                <Button
                  unstyled
                  type="button"
                  className="ui-jbc__btn"
                  onClick={() => onPick(champion)}
                >
                  Use {champion.name}
                </Button>
              </div>
            ) : null}
          </div>
        </section>
      ) : null}
    </div>
  );
}
