import {
  computed,
  defineComponent,
  h,
  onUnmounted,
  shallowRef,
  type PropType,
  type VNodeChild,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/conflict-radar/conflict-radar.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { withVars } from "../lib/css";

export interface WatchAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: VNodeChild;
  status?: "running" | "done";
}

export interface WatchEdit {
  agentId: string;
  lines: [number, number];
  summary?: string;
  active?: boolean;
}

export interface WatchFile {
  path: string;
  edits: WatchEdit[];
}

export interface ConflictRadarProps {
  agents: WatchAgent[];
  files: WatchFile[];
  title?: string;
  resolved?: Record<string, string>;
  onResolve?: (path: string, agentId: string) => void;
  onMerge?: () => void;
  className?: string;
}

type BarRole = "none" | "edit" | "conflict" | "kept" | "lost";

interface Span {
  agentId: string;
  span: [number, number] | null;
  summary?: string;
  active?: boolean;
}

interface CleanFile {
  path: string;
  edits: Span[];
}

interface Overlap {
  agents: string[];
  from: number;
  to: number;
}

const TIP_WORD: Record<BarRole, string> = {
  none: "",
  edit: "Changed",
  conflict: "Conflict",
  kept: "Kept",
  lost: "Left out",
};

const KPI_WORD = {
  files: ["File", "Files"],
  conflicts: ["Conflict", "Conflicts"],
  kept: ["Kept", "Kept"],
} as const;

const num = (value: number): string => value.toLocaleString("en-US");

const plural = (value: number, word: string, many = `${word}s`): string =>
  `${num(value)} ${value === 1 ? word : many}`;

const lineRange = ([from, to]: [number, number]): string =>
  from === to ? `line ${num(from)}` : `lines ${num(from)}–${num(to)}`;

/** A pair's line span, ordered; null when neither end is a number. */
function spanOf(lines: WatchEdit["lines"] | undefined): [number, number] | null {
  if (!Array.isArray(lines)) return null;
  const first = lines[0];
  const second = lines[1];
  const low = Number.isFinite(first) ? first : second;
  const high = Number.isFinite(second) ? second : first;
  if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
  return [Math.min(low, high), Math.max(low, high)];
}

function splitPath(path: string): [string, string] {
  const cut = path.lastIndexOf("/") + 1;
  return [path.slice(0, cut), path.slice(cut)];
}

/** Every agent whose lines cross someone else's on this file, with the joined span. */
function overlaps(edits: Span[]): Overlap | null {
  const agents = new Set<string>();
  let from = Number.POSITIVE_INFINITY;
  let to = Number.NEGATIVE_INFINITY;
  edits.forEach((edit, index) => {
    for (const other of edits.slice(index + 1)) {
      if (!edit.span || !other.span) continue;
      if (edit.agentId === other.agentId) continue;
      if (edit.span[0] > other.span[1] || other.span[0] > edit.span[1]) continue;
      agents.add(edit.agentId).add(other.agentId);
      from = Math.min(from, edit.span[0], other.span[0]);
      to = Math.max(to, edit.span[1], other.span[1]);
    }
  });
  return agents.size > 0 ? { agents: [...agents], from, to } : null;
}

const Mark = defineComponent({
  name: "Mark",
  props: { agent: { type: Object as PropType<WatchAgent>, required: true } },
  setup(props) {
    const broken = shallowRef(false);
    return () => {
      const logo = props.agent.avatar && !broken.value;
      const initials = props.agent.name
        .trim()
        .split(/\s+/)
        .filter((word) => /^\p{L}/u.test(word))
        .filter((word) => !/^(jr|sr|ii|iii|iv)\.?$/i.test(word));
      const letters =
        (initials.length > 1 ? [initials[0], initials[initials.length - 1]] : initials)
          .map((word) => (word ?? "").charAt(0))
          .join("")
          .toUpperCase() ||
        props.agent.name.charAt(0) ||
        "?";
      return h(
        "span",
        {
          className: "ui-crc__avatar",
          "data-logo": logo ? "" : undefined,
          onErrorCapture: () => {
            broken.value = true;
          },
        },
        (logo ? props.agent.avatar : letters) as never,
      );
    };
  },
});

const Legend = defineComponent({
  name: "Legend",
  props: { place: { type: String as PropType<"head" | "foot">, required: true } },
  setup(props) {
    return () =>
      h(
        "span",
        {
          className: "ui-crc__legend",
          "data-place": props.place,
          "aria-hidden": "true",
        },
        [
          h("span", {}, [
            h("span", {
              className: "ui-crc__bar-s",
              "data-role": "edit",
              "data-key": "",
            }),
            "Changed",
          ]),
          h("span", {}, [
            h("span", {
              className: "ui-crc__bar-s",
              "data-role": "conflict",
              "data-key": "",
            }),
            "Conflict",
          ]),
          h("span", {}, [
            h("span", {
              className: "ui-crc__bar-s",
              "data-role": "kept",
              "data-key": "",
            }),
            "Kept",
          ]),
        ],
      );
  },
});

export const ConflictRadar = defineComponent({
  name: "ConflictRadar",
  inheritAttrs: false,
  props: {
    agents: { type: Array as PropType<WatchAgent[]>, required: true },
    files: { type: Array as PropType<WatchFile[]>, required: true },
    title: { type: String, default: "Parallel work" },
    resolved: { type: Object as PropType<Record<string, string>>, default: undefined },
    onResolve: {
      type: Function as PropType<(path: string, agentId: string) => void>,
      default: undefined,
    },
    onMerge: { type: Function as PropType<() => void>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const ownPicks = shallowRef<Record<string, string>>({});
    const picks = computed(() => props.resolved ?? ownPicks.value);
    const focusPath = shallowRef<string | null>(null);
    let closeTimer: ReturnType<typeof setTimeout> | undefined;

    onUnmounted(() => clearTimeout(closeTimer));

    const roster = computed(() => {
      const list: WatchAgent[] = [];
      for (const agent of props.agents ?? []) {
        if (!agent) continue;
        if (list.some((entry) => entry.id === agent.id)) continue;
        list.push({ ...agent, name: agent.name.trim() || agent.id });
      }
      return list;
    });

    const rows = computed<CleanFile[]>(() => {
      const list: CleanFile[] = [];
      for (const file of props.files ?? []) {
        if (!file) continue;
        const edits: Span[] = [];
        for (const edit of file.edits ?? []) {
          if (!edit || !roster.value.some((agent) => agent.id === edit.agentId)) continue;
          edits.push({
            agentId: edit.agentId,
            summary: edit.summary,
            active: edit.active,
            span: spanOf(edit.lines),
          });
        }
        const existing = list.find((row) => row.path === file.path);
        if (existing) existing.edits.push(...edits);
        else list.push({ path: file.path ?? "", edits });
      }
      return list;
    });

    const named = (agentId: string): WatchAgent | undefined =>
      roster.value.find((agent) => agent.id === agentId);

    const board = computed(() =>
      rows.value.map((row) => {
        const conflict = overlaps(row.edits);
        const pick =
          conflict &&
          picks.value[row.path] !== undefined &&
          conflict.agents.includes(picks.value[row.path]!)
            ? picks.value[row.path]
            : undefined;
        const state: "conflict" | "settled" | "clean" = conflict
          ? pick
            ? "settled"
            : "conflict"
          : "clean";
        return { file: row, conflict, pick, state };
      }),
    );

    const open = computed(() => board.value.filter((entry) => entry.state === "conflict"));
    const overlapping = computed(() => board.value.filter((entry) => entry.conflict));
    const shown = computed(
      () =>
        board.value.find((entry) => entry.conflict && entry.file.path === focusPath.value) ??
        open.value[0] ??
        overlapping.value[overlapping.value.length - 1],
    );

    const stillRunning = computed(
      () => roster.value.filter((agent) => agent.status !== "done").length,
    );
    const branches = computed(
      () =>
        roster.value.filter((agent) =>
          board.value.some((entry) => entry.file.edits.some((edit) => edit.agentId === agent.id)),
        ).length,
    );
    const mergeReady = computed(
      () => open.value.length === 0 && stillRunning.value === 0 && branches.value > 0,
    );

    const mergeLabel = computed(() =>
      open.value.length
        ? `${plural(open.value.length, "conflict")} to settle`
        : stillRunning.value
          ? `Waiting for ${plural(stillRunning.value, "agent")}`
          : branches.value
            ? `Merge ${plural(branches.value, "branch", "branches")}`
            : "Nothing to merge",
    );

    const settle = (path: string, agentId: string): void => {
      if (props.resolved === undefined) {
        ownPicks.value = { ...ownPicks.value, [path]: agentId };
      }
      props.onResolve?.(path, agentId);
      focusPath.value = path;
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        focusPath.value = null;
      }, 700);
    };

    const statsOf = (agentId: string) => {
      const touched = board.value.filter((entry) =>
        entry.file.edits.some((edit) => edit.agentId === agentId),
      );
      return {
        files: touched.length,
        conflicts: touched.filter(
          (entry) => entry.state === "conflict" && entry.conflict?.agents.includes(agentId),
        ).length,
        kept: touched.filter((entry) => entry.pick === agentId).length,
      };
    };

    const calm = computed(() =>
      stillRunning.value
        ? `Watching ${plural(stillRunning.value, "agent")} for overlaps`
        : branches.value > 1
          ? "No overlaps – the branches merge cleanly"
          : branches.value
            ? "No overlaps – the branch merges cleanly"
            : "No changes yet",
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-crc", props.className, attrClass as string | undefined);
      return h("div", { ...rest, className: classValue }, [
        h(
          "div",
          { className: "ui-crc__card", style: withVars({ "--ui-crc-n": roster.value.length }) },
          [
            h("header", { className: "ui-crc__bar" }, [
              h("span", { className: "ui-crc__radar" }, [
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
                    h("circle", {
                      cx: "8",
                      cy: "8",
                      r: "6.4",
                      stroke: "currentColor",
                      "stroke-width": "1.3",
                      opacity: "0.45",
                    }),
                    h("circle", {
                      cx: "8",
                      cy: "8",
                      r: "3.3",
                      stroke: "currentColor",
                      "stroke-width": "1.3",
                      opacity: "0.7",
                    }),
                    h("path", {
                      d: "M8 8 12.6 3.4",
                      stroke: "currentColor",
                      "stroke-width": "1.3",
                      "stroke-linecap": "round",
                    }),
                    h("circle", { cx: "11.2", cy: "10.6", r: "1.3", fill: "currentColor" }),
                  ],
                ),
              ]),
              h("span", { className: "ui-crc__title", title: props.title }, props.title),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  className: "ui-crc__merge",
                  "data-ready": mergeReady.value ? "" : undefined,
                  disabled: !mergeReady.value,
                  onClick: () => props.onMerge?.(),
                },
                { default: () => h("span", {}, mergeLabel.value) },
              ),
            ]),
            h("div", { className: "ui-crc__grid", role: "table", "aria-label": "Files by agent" }, [
              h("div", { className: "ui-crc__row", "data-head": "", role: "row" }, [
                h("span", { className: "ui-crc__file", role: "columnheader" }, [
                  h("span", { className: "ui-crc__sr" }, "File"),
                  h(Legend, { place: "head" }),
                ]),
                h(
                  "span",
                  { className: "ui-crc__cells" },
                  roster.value.map((agent, index) => {
                    const working = agent.status !== "done";
                    const stat = statsOf(agent.id);
                    return h(
                      "span",
                      {
                        key: agent.id,
                        className: "ui-crc__head",
                        role: "columnheader",
                        "data-status": working ? "running" : "done",
                        "data-last": index === roster.value.length - 1 ? "true" : undefined,
                      },
                      [
                        h(Mark, { agent }),
                        h("span", { className: "ui-crc__hname", title: agent.name }, agent.name),
                        h("span", { className: "ui-crc__sr" }, working ? ", working" : ", done"),
                        h("span", { className: "ui-crc__kpi", "aria-hidden": "true" }, [
                          h("span", { className: "ui-crc__kpitop" }, [
                            h(Mark, { agent }),
                            h("b", {}, agent.name),
                            h(
                              "span",
                              { className: "ui-crc__kpistate" },
                              working ? "Working" : "Done",
                            ),
                          ]),
                          agent.model
                            ? h("span", { className: "ui-crc__kpimodel" }, agent.model)
                            : null,
                          h(
                            "span",
                            { className: "ui-crc__kpis" },
                            (["files", "conflicts", "kept"] as const).map((key) => {
                              const count = stat[key];
                              return h(
                                "span",
                                {
                                  key,
                                  "data-kpi": key,
                                  "data-zero": count === 0 ? "true" : undefined,
                                },
                                [h("b", {}, num(count)), KPI_WORD[key][count === 1 ? 0 : 1]],
                              );
                            }),
                          ),
                        ]),
                      ],
                    );
                  }),
                ),
              ]),
              ...board.value.map(({ file, conflict, pick, state }, index) => {
                const [dir, fname] = splitPath(file.path);
                const cells = conflict
                  ? conflict.agents
                      .map((agentId) => roster.value.findIndex((agent) => agent.id === agentId))
                      .filter((at) => at >= 0)
                  : [];
                const content: VNodeChild[] = [
                  h("span", { className: "ui-crc__file", role: "cell" }, [
                    h("span", {
                      className: "ui-crc__dot",
                      "data-state": state,
                      "aria-hidden": "true",
                    }),
                    h("span", { className: "ui-crc__sr" }, [
                      state === "conflict" ? "Conflict: " : state === "settled" ? "Settled: " : "",
                    ]),
                    h("span", { className: "ui-crc__path", title: file.path }, [
                      h("span", { className: "ui-crc__dir" }, dir),
                      h("span", { className: "ui-crc__fname" }, fname),
                    ]),
                  ]),
                  h("span", { className: "ui-crc__cells" }, [
                    cells.length > 1
                      ? h("span", {
                          className: "ui-crc__link",
                          style: withVars({
                            "--a": Math.min(...cells),
                            "--b": Math.max(...cells),
                          }),
                          "aria-hidden": "true",
                          key: conflict?.agents.join(),
                        })
                      : null,
                    ...roster.value.map((agent, at) => {
                      const edit = file.edits.find((entry) => entry.agentId === agent.id);
                      const clashing = conflict?.agents.includes(agent.id) ?? false;
                      const role: BarRole = edit
                        ? pick && clashing
                          ? pick === agent.id
                            ? "kept"
                            : "lost"
                          : clashing
                            ? "conflict"
                            : "edit"
                        : "none";
                      const writing = Boolean(edit?.active) && !pick;
                      const others =
                        clashing && !pick
                          ? conflict!.agents
                              .filter((agentId) => agentId !== agent.id)
                              .map((agentId) => named(agentId)?.name ?? agentId)
                          : [];
                      return h(
                        "span",
                        {
                          key: agent.id,
                          className: "ui-crc__cell",
                          role: "cell",
                          "data-last": at === roster.value.length - 1 ? "true" : undefined,
                        },
                        [
                          h("span", {
                            className: "ui-crc__bar-s",
                            "data-role": role,
                            "data-active": writing ? "" : undefined,
                          }),
                          edit
                            ? h("span", { className: "ui-crc__tip", "data-role": role }, [
                                h("span", { className: "ui-crc__tiptop" }, [
                                  h("b", {}, agent.name),
                                  h(
                                    "span",
                                    { className: "ui-crc__tipstate" },
                                    writing ? "Writing…" : TIP_WORD[role],
                                  ),
                                ]),
                                edit.span || others.length > 0
                                  ? h(
                                      "span",
                                      { className: "ui-crc__tipmeta" },
                                      [
                                        edit.span && lineRange(edit.span).replace(/^l/, "L"),
                                        others.length > 0 && `overlaps ${others.join(", ")}`,
                                      ]
                                        .filter(Boolean)
                                        .join(" · "),
                                    )
                                  : null,
                              ])
                            : null,
                        ],
                      );
                    }),
                  ]),
                ];

                if (!conflict) {
                  return h(
                    "div",
                    {
                      key: file.path,
                      role: "row",
                      className: "ui-crc__row",
                      "data-state": state,
                      "data-alt": index % 2 === 1 ? "true" : undefined,
                    },
                    content,
                  );
                }

                return h(
                  Button,
                  {
                    unstyled: true,
                    key: file.path,
                    type: "button",
                    role: "row",
                    className: "ui-crc__row",
                    "data-state": state,
                    "data-alt": index % 2 === 1 ? "true" : undefined,
                    "aria-pressed": shown.value?.file.path === file.path,
                    onClick: () => {
                      focusPath.value = file.path;
                    },
                  },
                  { default: () => content },
                );
              }),
              h(Legend, { place: "foot" }),
            ]),
            h("section", { className: "ui-crc__pick", "aria-live": "polite" }, [
              shown.value?.conflict
                ? [
                    h("div", { className: "ui-crc__phead" }, [
                      h(
                        "span",
                        { className: "ui-crc__ptitle" },
                        shown.value.state === "settled" ? "Settled" : "Pick a way",
                      ),
                      h(
                        "span",
                        {
                          className: "ui-crc__where",
                          title: `${
                            shown.value.file.path === "" ? "the file" : shown.value.file.path
                          } · ${lineRange([shown.value.conflict.from, shown.value.conflict.to])}`,
                        },
                        [
                          splitPath(shown.value.file.path)[1],
                          " · ",
                          lineRange([shown.value.conflict.from, shown.value.conflict.to]),
                        ],
                      ),
                    ]),
                    h(
                      "div",
                      {
                        className: "ui-crc__ways",
                        role: "radiogroup",
                        "aria-label": `Ways to settle ${shown.value.file.path}`,
                      },
                      shown.value.conflict.agents.map((agentId) => {
                        const agent = named(agentId);
                        const edit = shown.value!.file.edits.find(
                          (entry) => entry.agentId === agentId,
                        );
                        const retained = shown.value!.pick === agentId;
                        return h(
                          Button,
                          {
                            unstyled: true,
                            key: agentId,
                            type: "button",
                            role: "radio",
                            "aria-checked": retained,
                            className: "ui-crc__way",
                            "data-lost":
                              shown.value!.pick !== undefined && !retained ? "" : undefined,
                            onClick: () => settle(shown.value!.file.path, agentId),
                          },
                          {
                            default: () => [
                              h("span", { className: "ui-crc__wtop" }, [
                                h(Mark, {
                                  agent: agent ?? { id: agentId, name: agentId },
                                }),
                                h(
                                  "span",
                                  { className: "ui-crc__wname", title: agent?.name ?? agentId },
                                  agent?.name ?? agentId,
                                ),
                                retained
                                  ? h("span", { className: "ui-crc__kept" }, [
                                      h(
                                        "svg",
                                        {
                                          width: "12",
                                          height: "12",
                                          viewBox: "0 0 12 12",
                                          fill: "none",
                                          "aria-hidden": "true",
                                        },
                                        [
                                          h("path", {
                                            d: "m2.8 6.3 2.1 2.1 4.3-4.6",
                                            stroke: "currentColor",
                                            "stroke-width": "1.5",
                                            "stroke-linecap": "round",
                                            "stroke-linejoin": "round",
                                          }),
                                        ],
                                      ),
                                      " Kept",
                                    ])
                                  : null,
                              ]),
                              h(
                                "span",
                                { className: "ui-crc__summary", title: edit?.summary },
                                edit?.summary ||
                                  (edit?.span
                                    ? `Changes ${lineRange(edit.span)}`
                                    : "Changes this file"),
                              ),
                            ],
                          },
                        );
                      }),
                    ),
                  ]
                : h("div", { className: "ui-crc__calm" }, calm.value),
            ]),
          ],
        ),
      ]);
    };
  },
});
