import {
  computed,
  defineComponent,
  h,
  onMounted,
  onScopeDispose,
  ref,
  shallowRef,
  watch,
  type CSSProperties,
  type PropType,
  type VNode,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/judge-bracket/judge-bracket.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export interface Candidate {
  id: string;
  name: string;
  icon?: VNodeChild;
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

interface Match {
  key: string;
  round: number;
  match: number;
  pair: [Candidate | undefined, Candidate | undefined];
  result?: JudgeResult;
  winner?: Candidate;
}

function instanceElement(node: unknown): HTMLElement | null {
  if (!node) return null;
  if (node instanceof Element) return node as HTMLElement;
  if (typeof node !== "object") return null;
  const el = Reflect.get(node, "$el");
  return el instanceof HTMLElement ? el : null;
}

export const JudgeBracket = defineComponent({
  name: "JudgeBracket",
  inheritAttrs: false,
  props: {
    candidates: { type: Array as PropType<Candidate[]>, required: true },
    results: { type: Object as PropType<Record<string, JudgeResult>>, default: () => ({}) },
    comparing: { type: String, default: undefined },
    judge: { type: String, default: undefined },
    task: { type: String, default: undefined },
    onPick: { type: Function as PropType<(winner: Candidate) => void>, default: undefined },
    title: { type: String, default: "Judge" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const rootRef = shallowRef<HTMLElement | null>(null);
    const panelRef = shallowRef<HTMLElement | null>(null);
    const buttons = new Map<string, HTMLElement>();
    const width = ref(0);
    const open = shallowRef<string | null>(null);
    const panelHeight = ref<number | undefined>(undefined);

    const sizes = computed(() => roundSizes(props.candidates.length));
    const rounds = computed(() => sizes.value.length);
    const geometry = computed(() => layout(sizes.value, width.value));
    const narrow = computed(() => width.value > 0 && geometry.value.column < MIN_COLUMN);
    const byId = computed(() => {
      const map = new Map<string, Candidate>();
      props.candidates.forEach((candidate) => map.set(candidate.id, candidate));
      return map;
    });
    const resolved = computed(() => {
      const table = new Map<string, [Candidate | undefined, Candidate | undefined]>();
      sizes.value.forEach((size, round) => {
        for (let match = 0; match < size; match += 1) {
          const key = matchKey(round, match);
          if (round === 0) {
            table.set(key, [props.candidates[match * 2], props.candidates[match * 2 + 1]]);
            continue;
          }
          const upper = table.get(matchKey(round - 1, match * 2));
          const lower = table.get(matchKey(round - 1, match * 2 + 1));
          table.set(key, [
            winnerOf(round - 1, match * 2, upper, props.results, byId.value),
            winnerOf(round - 1, match * 2 + 1, lower, props.results, byId.value),
          ]);
        }
      });
      return table;
    });
    const matches = computed(() => {
      const list: Match[] = [];
      sizes.value.forEach((size, round) => {
        for (let match = 0; match < size; match += 1) {
          const key = matchKey(round, match);
          const pair = resolved.value.get(key) ?? [undefined, undefined];
          const result = props.results[key];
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
              : winnerOf(round, match, pair, props.results, byId.value);
          list.push({ key, round, match, pair, result, winner });
        }
      });
      return list;
    });
    const champion = computed(() => matches.value[matches.value.length - 1]?.winner);
    const decided = computed(() => matches.value.filter((entry) => Boolean(entry.winner)).length);
    const undecidedRound = computed(() => {
      for (let round = 0; round < rounds.value; round += 1) {
        if (matches.value.some((entry) => entry.round === round && !entry.winner)) return round;
      }
      return -1;
    });
    const comparingKey = computed(() =>
      props.comparing &&
      resolved.value.get(props.comparing)?.[0] &&
      resolved.value.get(props.comparing)?.[1] &&
      !props.results[props.comparing]
        ? props.comparing
        : undefined,
    );
    const comparingMatch = computed(() =>
      props.comparing ? matches.value.find((entry) => entry.key === props.comparing) : undefined,
    );
    const lastDecided = computed(() =>
      matches.value.reduce<Match | undefined>(
        (found, entry) => (entry.winner ? entry : found),
        undefined,
      ),
    );
    const shownMatch = computed(
      () =>
        (open.value ? matches.value.find((entry) => entry.key === open.value) : undefined) ??
        comparingMatch.value ??
        (champion.value
          ? matches.value[matches.value.length - 1]
          : (lastDecided.value ?? matches.value[0])),
    );
    const shownKey = computed(() => shownMatch.value?.key ?? null);
    const shownPair = computed(() => shownMatch.value?.pair ?? [undefined, undefined]);
    const shownResult = computed(() => shownMatch.value?.result);

    const lines = computed(() => {
      if (narrow.value) return [];
      const list: Array<{ id: string; state: string; d: string; step?: number }> = [];
      for (const entry of matches.value) {
        if (entry.round >= rounds.value - 1) continue;
        const x0 = (geometry.value.x[entry.round] ?? 0) + geometry.value.column;
        const x1 = geometry.value.x[entry.round + 1] ?? 0;
        const y2 = geometry.value.center[entry.round]?.[entry.match] ?? 0;
        for (const side of [0, 1] as const) {
          const candidate = entry.pair[side];
          const y1 =
            (geometry.value.top[entry.round]?.[entry.match] ?? 0) +
            (side === 0
              ? SLOT / 2
              : (geometry.value.heights[entry.round]?.[entry.match] ?? 0) - SLOT / 2);
          const state = entry.result
            ? candidate && entry.result.winner === candidate.id
              ? "won"
              : "lost"
            : "open";
          list.push({ id: `${entry.key}-${side}`, state, d: edgePath(x0, y1, x1, y2) });
        }
      }
      if (champion.value) {
        for (const entry of matches.value) {
          if (entry.round >= rounds.value - 1 || entry.winner?.id !== champion.value.id) continue;
          const side = entry.pair[0]?.id === champion.value.id ? 0 : 1;
          const x0 = (geometry.value.x[entry.round] ?? 0) + geometry.value.column;
          const x1 = geometry.value.x[entry.round + 1] ?? 0;
          const y2 = geometry.value.center[entry.round]?.[entry.match] ?? 0;
          const y1 =
            (geometry.value.top[entry.round]?.[entry.match] ?? 0) +
            (side === 0
              ? SLOT / 2
              : (geometry.value.heights[entry.round]?.[entry.match] ?? 0) - SLOT / 2);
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

    onMounted(() => {
      const element = rootRef.value;
      if (!element) return;
      const measure = () => {
        width.value = element.getBoundingClientRect().width;
      };
      measure();
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      onScopeDispose(() => observer.disconnect());
    });

    watch(
      shownKey,
      (key, _previous, onCleanup) => {
        if (key === null) return;
        const element = panelRef.value;
        if (!element) return;
        const measure = () => {
          panelHeight.value = element.getBoundingClientRect().height;
        };
        measure();
        if (typeof ResizeObserver === "undefined") return;
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        onCleanup(() => observer.disconnect());
      },
      { flush: "post", immediate: true },
    );

    const focusKey = (key: string | undefined) => {
      if (key) buttons.get(key)?.focus();
    };

    const navigate = (event: KeyboardEvent, entry: Match, flat: number) => {
      const round = entry.round;
      const index = entry.match;
      if (event.key === "Escape") {
        if (open.value) {
          event.preventDefault();
          open.value = null;
        }
        return;
      }
      if (narrow.value) {
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        const next = matches.value[flat + (event.key === "ArrowDown" ? 1 : -1)];
        if (!next) return;
        event.preventDefault();
        focusKey(next.key);
        return;
      }
      let key: string | undefined;
      if (event.key === "ArrowDown") key = matchKey(round, index + 1);
      else if (event.key === "ArrowUp") key = matchKey(round, index - 1);
      else if (event.key === "ArrowRight" && round + 1 < rounds.value) {
        key = matchKey(round + 1, Math.floor(index / 2));
      } else if (event.key === "ArrowLeft" && round > 0) key = matchKey(round - 1, index * 2);
      if (!key || !buttons.has(key)) return;
      event.preventDefault();
      focusKey(key);
    };

    const toggle = (key: string) => {
      open.value = open.value === key ? null : key;
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const currentGeometry = geometry.value;
      const currentNarrow = narrow.value;
      const currentMatches = matches.value;
      const currentRounds = rounds.value;
      const shown = shownMatch.value;

      const renderSlot = (entry: Match, side: 0 | 1): VNode => {
        const candidate = entry.pair[side];
        const isWinner = Boolean(entry.result && candidate && entry.result.winner === candidate.id);
        const isLoser = Boolean(entry.result && candidate && entry.result.winner !== candidate.id);
        const isChamp = isWinner && entry.round === currentRounds - 1;
        const score = entry.result?.scores?.[side];
        return h(
          "span",
          {
            class: "ui-jbc__slot",
            "data-side": side === 0 ? "a" : "b",
            "data-empty": candidate ? undefined : "",
            "data-won": isWinner ? "" : undefined,
            "data-lost": isLoser ? "" : undefined,
            "data-champ": isChamp ? "" : undefined,
            style: isChamp ? withVars({ "--ui-jbc-rounds": currentRounds }) : undefined,
          },
          candidate
            ? h(
                "span",
                { class: "ui-jbc__slot-in", "data-arrive": entry.round > 0 ? "" : undefined },
                [
                  candidate.icon ? h("span", { class: "ui-jbc__tile" }, [candidate.icon]) : null,
                  h("span", { class: "ui-jbc__name", dir: "auto", title: candidate.name }, [
                    candidate.name,
                  ]),
                  isChamp
                    ? h("span", { class: "ui-jbc__cup", "aria-label": "Winner" }, [
                        h(
                          "svg",
                          {
                            width: "12",
                            height: "12",
                            viewBox: "0 0 24 24",
                            fill: "none",
                            "aria-hidden": "true",
                          },
                          [
                            h("path", {
                              d: "M7 4h10v5a5 5 0 0 1-10 0V4Z",
                              fill: "currentColor",
                            }),
                            h("path", {
                              d: "M7 6H4.5v1.5A3.5 3.5 0 0 0 8 11M17 6h2.5v1.5A3.5 3.5 0 0 1 16 11M12 14v4M8.5 20h7",
                              stroke: "currentColor",
                              "stroke-width": "2",
                              "stroke-linecap": "round",
                            }),
                          ],
                        ),
                      ])
                    : null,
                  score !== undefined && !currentNarrow
                    ? h("span", { class: "ui-jbc__score" }, [score.toFixed(1)])
                    : isWinner && !isChamp && !currentNarrow
                      ? h("span", { class: "ui-jbc__won", "aria-hidden": "true" }, [
                          h(
                            "svg",
                            { width: "10", height: "10", viewBox: "0 0 24 24", fill: "none" },
                            [
                              h("path", {
                                d: "M5 14.5C5 14.5 6.5 14.5 8.5 18C8.5 18 14.06 8.83 19 7",
                                stroke: "currentColor",
                                "stroke-linecap": "round",
                                "stroke-linejoin": "round",
                                "stroke-width": "3",
                              }),
                            ],
                          ),
                        ])
                      : null,
                ],
              )
            : entry.round === 0 && entry.winner
              ? h("span", { class: "ui-jbc__bye" }, ["No opponent"])
              : (null as never),
        );
      };

      const renderMatch = (entry: Match, flat: number): VNode => {
        const [upper, lower] = entry.pair;
        const size = sizes.value[entry.round] ?? 0;
        const name = roundName(entry.round, currentRounds);
        const heading = `${name}${size > 1 ? ` ${entry.match + 1}` : ""}`;
        const bye = upper ?? lower;
        const label =
          entry.round === 0 && Boolean(upper) !== Boolean(lower)
            ? `${heading}: ${bye?.name ?? "to be decided"} moves on without an opponent`
            : `${heading}: ${upper?.name ?? "to be decided"} against ${lower?.name ?? "to be decided"}${
                entry.winner
                  ? `, ${entry.winner.name} won`
                  : comparingKey.value === entry.key
                    ? ", being judged"
                    : ""
              }`;
        const style: CSSProperties = currentNarrow
          ? withVars({ "--ui-jbc-gap": `${FIRST_GAP}px` })
          : withVars({
              left: `${num(currentGeometry.x[entry.round] ?? 0)}px`,
              top: `${num(currentGeometry.top[entry.round]?.[entry.match] ?? 0)}px`,
              width: `${num(currentGeometry.column)}px`,
              height: `${num(currentGeometry.heights[entry.round]?.[entry.match] ?? FIRST_HEIGHT)}px`,
              "--ui-jbc-gap": `${num(currentGeometry.gap[entry.round]?.[entry.match] ?? FIRST_GAP)}px`,
            });
        return h(
          Button,
          {
            unstyled: true,
            key: entry.key,
            ref: (instance: unknown) => {
              const element = instanceElement(instance);
              if (element) buttons.set(entry.key, element);
              else buttons.delete(entry.key);
            },
            type: "button",
            className: currentNarrow ? "ui-jbc__match ui-jbc__match--row" : "ui-jbc__match",
            "data-key": entry.key,
            "data-live": comparingKey.value === entry.key ? "" : undefined,
            "data-dim": open.value && open.value !== entry.key ? "" : undefined,
            "aria-pressed": shownKey.value === entry.key,
            "aria-label": label,
            disabled: !upper && !lower,
            style,
            onClick: () => toggle(entry.key),
            onKeydown: (event: KeyboardEvent) => navigate(event, entry, flat),
          },
          { default: () => [renderSlot(entry, 0), renderSlot(entry, 1)] },
        );
      };

      let flat = 0;
      const renderList = (round: number): VNode =>
        h(
          "div",
          {
            class: "ui-jbc__list",
            key: matchKey(round, 0),
            "data-on": round === undecidedRound.value ? "" : undefined,
          },
          [
            h("span", { class: "ui-jbc__list-name" }, [roundName(round, currentRounds)]),
            currentMatches
              .filter((entry) => entry.round === round)
              .map((entry) => renderMatch(entry, (flat += 1) - 1)),
          ],
        );

      return h(
        "div",
        {
          ...rest,
          ref: rootRef,
          class: cn("ui-jbc", props.className, attrClass as string | undefined),
          "data-narrow": currentNarrow ? "" : undefined,
          "data-picking": open.value ? "" : undefined,
        },
        [
          h("header", { class: "ui-jbc__head" }, [
            h("span", { class: "ui-jbc__mark" }, [
              h(
                "svg",
                {
                  width: "16",
                  height: "16",
                  viewBox: "0 0 16 16",
                  fill: "none",
                  "aria-hidden": "true",
                },
                [
                  h("path", {
                    d: "M2 3.5h3.5v9H2M5.5 8h3.5",
                    stroke: "currentColor",
                    "stroke-width": "1.5",
                    "stroke-linecap": "round",
                    "stroke-linejoin": "round",
                    opacity: "0.45",
                  }),
                  h("rect", {
                    x: "9.5",
                    y: "5.6",
                    width: "5",
                    height: "4.8",
                    rx: "1.4",
                    fill: "currentColor",
                  }),
                ],
              ),
            ]),
            h("span", { class: "ui-jbc__title" }, [props.title]),
            props.task
              ? h("span", { class: "ui-jbc__task", dir: "auto", title: props.task }, [props.task])
              : null,
            h(
              "span",
              {
                class: "ui-jbc__live",
                "data-on": comparingKey.value ? "" : undefined,
                "aria-hidden": comparingKey.value ? undefined : true,
              },
              [
                h(
                  "svg",
                  {
                    class: "ui-jbc__spin",
                    width: "10",
                    height: "10",
                    viewBox: "0 0 24 24",
                    fill: "none",
                    "aria-hidden": "true",
                  },
                  [
                    h("circle", {
                      cx: "12",
                      cy: "12",
                      r: "8.5",
                      stroke: "currentColor",
                      "stroke-opacity": "0.25",
                      "stroke-width": "3",
                    }),
                    h("path", {
                      d: "M12 3.5A8.5 8.5 0 0 1 20.5 12",
                      stroke: "currentColor",
                      "stroke-linecap": "round",
                      "stroke-width": "3",
                    }),
                  ],
                ),
                "Judging",
              ],
            ),
            h("span", { class: "ui-jbc__sum", "aria-live": "polite" }, [
              champion.value
                ? `${champion.value.name} wins`
                : undecidedRound.value >= 0
                  ? `${roundName(undecidedRound.value, currentRounds)} · ${decided.value}/${currentMatches.length}`
                  : `${decided.value}/${currentMatches.length}`,
            ]),
          ]),
          h(
            "div",
            {
              class: "ui-jbc__bracket",
              role: "group",
              "aria-label": `${props.candidates.length} attempts${props.judge ? `, judged by ${props.judge}` : ""}`,
              style: currentNarrow ? undefined : { height: `${num(currentGeometry.height)}px` },
            },
            currentNarrow
              ? sizes.value.map((_, round) => renderList(round))
              : [
                  h("div", { class: "ui-jbc__rounds", "aria-hidden": "true" }, [
                    sizes.value.map((_, round) =>
                      h(
                        "span",
                        {
                          key: matchKey(round, 0),
                          "data-on": round === undecidedRound.value ? "" : undefined,
                          style: {
                            left: `${num(currentGeometry.x[round] ?? 0)}px`,
                            width: `${num(currentGeometry.column)}px`,
                          },
                        },
                        [roundName(round, currentRounds)],
                      ),
                    ),
                  ]),
                  h(
                    "svg",
                    {
                      class: "ui-jbc__lines",
                      width: width.value ? num(currentGeometry.width) : undefined,
                      height: num(currentGeometry.height),
                      "aria-hidden": "true",
                    },
                    [
                      lines.value.map((line) =>
                        line.step !== undefined
                          ? h("path", {
                              key: line.id,
                              class: "ui-jbc__line ui-jbc__line--path",
                              d: line.d,
                              pathLength: 1,
                              style: withVars({ "--ui-jbc-step": line.step }),
                            })
                          : h("path", {
                              key: line.id,
                              class: "ui-jbc__line",
                              "data-state": line.state,
                              d: line.d,
                            }),
                      ),
                    ],
                  ),
                  currentMatches.map((entry) => renderMatch(entry, -1)),
                ],
          ),
          shown
            ? h(
                "section",
                {
                  class: "ui-jbc__panel",
                  "aria-label": "Match",
                  "aria-live": "polite",
                  style:
                    panelHeight.value !== undefined
                      ? { height: `${num(panelHeight.value)}px` }
                      : undefined,
                },
                [
                  h("div", { class: "ui-jbc__panel-in", ref: panelRef }, [
                    h("div", { class: "ui-jbc__panel-head" }, [
                      h("span", { class: "ui-jbc__panel-name" }, [
                        `${roundName(shown.round, currentRounds)}${
                          (sizes.value[shown.round] ?? 0) > 1 ? ` ${shown.match + 1}` : ""
                        }`,
                      ]),
                      h("span", { class: "ui-jbc__panel-meta" }, [
                        comparingMatch.value === shown
                          ? `${props.judge ?? "The judge"} is comparing…`
                          : shown.winner
                            ? props.judge
                              ? `Judged by ${props.judge}`
                              : "Judged"
                            : "Not judged yet",
                      ]),
                    ]),
                    h(
                      "div",
                      { class: "ui-jbc__versus" },
                      ([0, 1] as const).map((side) => {
                        const candidate = shownPair.value[side];
                        const isWinner = Boolean(
                          shownResult.value &&
                          candidate &&
                          shownResult.value.winner === candidate.id,
                        );
                        const isLoser = Boolean(
                          shownResult.value &&
                          candidate &&
                          shownResult.value.winner !== candidate.id,
                        );
                        const score = shownResult.value?.scores?.[side];
                        return h(
                          "div",
                          {
                            class: "ui-jbc__answer",
                            key: side === 0 ? "a" : "b",
                            "data-won": isWinner ? "" : undefined,
                            "data-lost": isLoser ? "" : undefined,
                          },
                          [
                            h("div", { class: "ui-jbc__answer-head" }, [
                              candidate?.icon
                                ? h("span", { class: "ui-jbc__tile" }, [candidate.icon])
                                : null,
                              h("span", { class: "ui-jbc__answer-name", dir: "auto" }, [
                                candidate?.name ?? "To be decided",
                              ]),
                              isWinner ? h("span", { class: "ui-jbc__badge" }, ["Winner"]) : null,
                              score !== undefined
                                ? h("span", { class: "ui-jbc__score" }, [score.toFixed(1)])
                                : null,
                            ]),
                            candidate?.meta
                              ? h("span", { class: "ui-jbc__answer-meta" }, [candidate.meta])
                              : null,
                            h(
                              "p",
                              {
                                class: "ui-jbc__output",
                                dir: "auto",
                                tabindex: candidate?.output ? 0 : undefined,
                                "aria-label": candidate?.output
                                  ? `Answer of ${candidate.name}`
                                  : undefined,
                              },
                              [
                                candidate?.output ??
                                  (candidate
                                    ? "No output given."
                                    : props.candidates.length
                                      ? "Waits for the round before."
                                      : "No attempts yet."),
                              ],
                            ),
                          ],
                        );
                      }),
                    ),
                    shownResult.value?.reason
                      ? h("p", { class: "ui-jbc__reason", dir: "auto" }, [shownResult.value.reason])
                      : null,
                    props.onPick &&
                    champion.value &&
                    shown === currentMatches[currentMatches.length - 1]
                      ? h("div", { class: "ui-jbc__actions" }, [
                          h(
                            Button,
                            {
                              unstyled: true,
                              type: "button",
                              className: "ui-jbc__btn",
                              onClick: () => props.onPick?.(champion.value as Candidate),
                            },
                            { default: () => [`Use ${champion.value?.name}`] },
                          ),
                        ])
                      : null,
                  ]),
                ],
              )
            : null,
        ],
      );
    };
  },
});
