import { computed, defineComponent, h, shallowRef, useId, type PropType, type VNode } from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-findings/agent-findings.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type FindingNode = VNode | string | number | null | undefined;

export type FindingStatus = "running" | "done" | "failed" | "waiting";
export type FindingSeverity = "critical" | "warning" | "note";

export interface FindingAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: FindingNode;
  step?: string;
  done: number;
  total: number;
  status?: FindingStatus;
}

export interface Finding {
  id: string;
  agentId: string;
  title: string;
  severity: FindingSeverity;
  location?: string;
  at: number | Date | string;
}

export interface AgentFindingsProps {
  agents: FindingAgent[];
  findings: Finding[];
  title?: string;
  rows?: number;
  now?: number;
  onOpen?: (finding: Finding) => void;
  className?: string;
}

/** The feed is a fixed 40px row stack; the CSS keeps `--ui-afc-row` in sync. */
const ROW = 40;
/** Marks (2 × 10px) + digit gaps (2 × 4px) + the 10px gap between the two totals. */
const FOUND_BASE = 38;

const WORD: Record<FindingSeverity, string> = {
  critical: "Critical",
  warning: "Warning",
  note: "Note",
};

/** The pixel mark fills in more squares the more severe the finding is. */
const MARK_FILL: Record<FindingSeverity, readonly [number, number, number, number]> = {
  critical: [1, 1, 1, 0.6],
  warning: [1, 0.6, 0.6, 0.3],
  note: [0.6, 0.3, 0.3, 0.3],
};

const Mark = defineComponent({
  name: "FindingsMark",
  props: { severity: { type: String as PropType<FindingSeverity>, required: true } },
  setup(props) {
    return () => {
      const [a, b, c, d] = MARK_FILL[props.severity];
      return h(
        "svg",
        {
          class: "ui-afc__mark",
          "data-severity": props.severity,
          width: "10",
          height: "10",
          viewBox: "0 0 10 10",
          "aria-hidden": "true",
        },
        [
          h("rect", {
            x: "0",
            y: "0",
            width: "4.5",
            height: "4.5",
            rx: "1",
            fill: "currentColor",
            opacity: a,
          }),
          h("rect", {
            x: "5.5",
            y: "0",
            width: "4.5",
            height: "4.5",
            rx: "1",
            fill: "currentColor",
            opacity: b,
          }),
          h("rect", {
            x: "0",
            y: "5.5",
            width: "4.5",
            height: "4.5",
            rx: "1",
            fill: "currentColor",
            opacity: c,
          }),
          h("rect", {
            x: "5.5",
            y: "5.5",
            width: "4.5",
            height: "4.5",
            rx: "1",
            fill: "currentColor",
            opacity: d,
          }),
        ],
      );
    };
  },
});

/** Seconds since the finding, as the chunk writes it: now, 12s, 4m, 2h, 3d. */
function atLabel(at: number, now: number): string {
  if (!Number.isFinite(at) || !Number.isFinite(now)) return "";
  const total = Math.max(0, Math.round((now - at) / 1000));
  if (total < 5) return "now";
  if (total < 60) return `${total}s`;
  if (total < 3_600) return `${Math.floor(total / 60)}m`;
  if (total < 86_400) return `${Math.floor(total / 3_600)}h`;
  return `${Math.floor(total / 86_400)}d`;
}

function stampOf(at: Finding["at"]): number {
  if (at instanceof Date) return at.getTime();
  if (typeof at === "number") return at;
  if (typeof at === "string") return Date.parse(at);
  return Number.NaN;
}

function severityOf(value: string): FindingSeverity {
  return value === "critical" || value === "warning" ? value : "note";
}

function countOf(value: number): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const named = words.filter((word) => /^[\p{L}\p{N}]/u.test(word));
  if (named.length > 0) {
    const picked = named.length > 1 ? [named[0]!, named[named.length - 1]!] : named;
    return picked
      .map((word) => Array.from(word)[0])
      .join("")
      .toUpperCase();
  }
  return words.length > 0 ? (Array.from(words[0]!)[0] ?? "") : "";
}

const bound = new WeakSet<HTMLElement>();

const Avatar = defineComponent({
  name: "FindingsAvatar",
  props: {
    avatar: { type: null as unknown as PropType<FindingNode>, default: undefined },
    name: { type: String, required: true },
  },
  setup(props) {
    const failed = shallowRef(false);
    const bind = (element: unknown) => {
      const node = element as HTMLElement | null;
      if (!node || bound.has(node)) return;
      bound.add(node);
      node.addEventListener(
        "error",
        () => {
          failed.value = true;
        },
        true,
      );
    };
    return () => {
      const show = props.avatar !== undefined && props.avatar !== null && !failed.value;
      return h("span", { class: "ui-afc__avatar", "data-logo": show ? "" : undefined, ref: bind }, [
        show ? props.avatar : initialsOf(props.name),
      ]);
    };
  },
});

interface Entry {
  key: string;
  src: Finding;
  id: string;
  agentId: string;
  title: string;
  severity: FindingSeverity;
  location?: string;
  at: number;
}

function entriesOf(findings: Finding[]): Entry[] {
  const seen = new Map<string, number>();
  return (Array.isArray(findings) ? findings : [])
    .filter((item) => item !== null && typeof item === "object")
    .map((item) => {
      const id = item.id;
      const count = seen.get(id) ?? 0;
      seen.set(id, count + 1);
      return {
        key: count > 0 ? `${id}#${count}` : id,
        src: item,
        id,
        agentId: item.agentId,
        title: item.title,
        severity: severityOf(item.severity),
        location: item.location,
        at: stampOf(item.at),
      };
    });
}

interface Agent {
  id: string;
  key: string;
  name: string;
  model?: string;
  avatar?: FindingNode;
  step?: string;
  done: number;
  total: number;
  status?: FindingStatus;
}

function agentsOf(agents: FindingAgent[]): Agent[] {
  const seen = new Map<string, number>();
  return (Array.isArray(agents) ? agents : [])
    .filter((item) => item !== null && typeof item === "object")
    .map((item) => {
      const id = item.id;
      const count = seen.get(id) ?? 0;
      seen.set(id, count + 1);
      const total = countOf(item.total);
      const status =
        item.status === "running" || item.status === "done" || item.status === "failed"
          ? item.status
          : undefined;
      return {
        id,
        key: count > 0 ? `${id}#${count}` : id,
        name: (item.name ?? "").trim() || id || "Agent",
        model: item.model,
        avatar: item.avatar,
        step: item.step,
        total,
        done: Math.min(countOf(item.done), total),
        status,
      };
    });
}

export const AgentFindings = defineComponent({
  name: "AgentFindings",
  inheritAttrs: false,
  props: {
    agents: { type: Array as PropType<FindingAgent[]>, required: true },
    findings: { type: Array as PropType<Finding[]>, required: true },
    title: { type: String, default: "Verification" },
    rows: { type: Number, default: 4 },
    now: { type: Number, default: undefined },
    onOpen: { type: Function as PropType<(finding: Finding) => void>, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const titleId = useId();
    const only = shallowRef<string | null>(null);
    const clock = useNow(
      () => props.now === undefined,
      () => props.now,
      5_000,
    );

    const listed = computed(() => agentsOf(props.agents));
    const found = computed(() => entriesOf(props.findings));
    const shownRows = computed(() =>
      typeof props.rows === "number" && Number.isFinite(props.rows) && props.rows >= 1
        ? Math.floor(props.rows)
        : 4,
    );

    const agentById = computed(() => new Map(listed.value.map((agent) => [agent.id, agent])));

    const scored = computed(() =>
      found.value
        .map((item) => ({ ...item, at: Number.isFinite(item.at) ? item.at : -Infinity }))
        .toSorted((left, right) => (right.at > left.at ? 1 : right.at < left.at ? -1 : 0)),
    );

    const filtered = computed(() =>
      only.value === null
        ? scored.value
        : scored.value.filter((item) => item.agentId === only.value),
    );
    const feed = computed(() => filtered.value.slice(0, shownRows.value + 1));

    const doneChecks = computed(() => listed.value.reduce((sum, agent) => sum + agent.done, 0));
    const totalChecks = computed(() => listed.value.reduce((sum, agent) => sum + agent.total, 0));
    const critical = computed(
      () => found.value.filter((item) => item.severity === "critical").length,
    );
    const warnings = computed(
      () => found.value.filter((item) => item.severity === "warning").length,
    );

    const foundByAgent = computed(() => {
      const map = new Map<string, { crit: number; warn: number }>();
      for (const item of found.value) {
        if (item.severity === "note") continue;
        const counts = map.get(item.agentId) ?? { crit: 0, warn: 0 };
        if (item.severity === "critical") counts.crit += 1;
        else counts.warn += 1;
        map.set(item.agentId, counts);
      }
      return map;
    });

    const countChars = computed(() =>
      listed.value.reduce(
        (widest, agent) =>
          Math.max(widest, `${formatCount(agent.done)}/${formatCount(agent.total)}`.length),
        1,
      ),
    );
    const foundChars = computed(() =>
      Math.max(
        1,
        ...listed.value.map((agent) => {
          const counts = foundByAgent.value.get(agent.id) ?? { crit: 0, warn: 0 };
          return Math.max(String(counts.crit).length, String(counts.warn).length);
        }),
      ),
    );

    const rootStyle = computed(() =>
      withVars({
        "--ui-afc-rows": shownRows.value,
        "--ui-afc-count-w": `${countChars.value}ch`,
        "--ui-afc-found-w": `calc(${FOUND_BASE}px + ${foundChars.value * 2}ch)`,
      }),
    );

    const filteredAgent = computed(() =>
      only.value === null ? null : (agentById.value.get(only.value) ?? null),
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-afc", props.className, attrClass as string | undefined);
      return h(
        "div",
        {
          ...rest,
          class: classValue,
          style: rootStyle.value,
          role: "group",
          "aria-labelledby": titleId,
        },
        [
          h("div", { class: "ui-afc__card" }, [
            h("header", { class: "ui-afc__bar" }, [
              h("span", { class: "ui-afc__spark" }, [
                h(
                  "svg",
                  { width: "14", height: "14", viewBox: "0 0 14 14", "aria-hidden": "true" },
                  [
                    h("path", {
                      d: "M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z",
                      fill: "currentColor",
                    }),
                    h("circle", {
                      cx: "11.6",
                      cy: "11.4",
                      r: "1.1",
                      fill: "currentColor",
                      opacity: "0.55",
                    }),
                  ],
                ),
              ]),
              h("span", { class: "ui-afc__title", id: titleId, title: props.title }, props.title),
              h("span", { class: "ui-afc__progress" }, [
                totalChecks.value > 0
                  ? `${formatCount(doneChecks.value)} of ${formatCount(totalChecks.value)} ${
                      totalChecks.value === 1 ? "check" : "checks"
                    }`
                  : "",
              ]),
              h(
                "span",
                {
                  class: "ui-afc__totals",
                  "aria-label": `${formatCount(critical.value)} critical, ${formatCount(
                    warnings.value,
                  )} ${warnings.value === 1 ? "warning" : "warnings"}`,
                },
                [
                  h(
                    "span",
                    {
                      "data-severity": "critical",
                      "data-zero": critical.value === 0 ? "true" : undefined,
                    },
                    [h("b", null, formatCount(critical.value)), "critical"],
                  ),
                  h(
                    "span",
                    {
                      "data-severity": "warning",
                      "data-zero": warnings.value === 0 ? "true" : undefined,
                    },
                    [
                      h("b", null, formatCount(warnings.value)),
                      ` ${warnings.value === 1 ? "warning" : "warnings"}`,
                    ],
                  ),
                ],
              ),
            ]),
            h("ul", { class: "ui-afc__agents", "aria-label": "Agents" }, [
              listed.value.length === 0
                ? h("li", { class: "ui-afc__none" }, "No agents yet")
                : null,
              ...listed.value.map((agent) => {
                const status: FindingStatus = agent.status
                  ? agent.status
                  : agent.done >= agent.total
                    ? "done"
                    : "running";
                const share = agent.total > 0 ? Math.min(100, (agent.done / agent.total) * 100) : 0;
                const pressed = only.value === agent.id;
                const dim = only.value !== null && !pressed;
                const counts = foundByAgent.value.get(agent.id) ?? { crit: 0, warn: 0 };
                const label = agent.model ? `${agent.name} · ${agent.model}` : agent.name;
                const step =
                  status === "done"
                    ? "All checks done"
                    : status === "failed"
                      ? "Stopped"
                      : agent.step;
                return h("li", { key: agent.key }, [
                  h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-afc__agent",
                      "data-status": status,
                      "aria-pressed": pressed,
                      "data-dim": dim ? "" : undefined,
                      title: label,
                      onClick: () => {
                        only.value = pressed ? null : agent.id;
                      },
                    },
                    () => [
                      h(Avatar, { avatar: agent.avatar, name: agent.name }),
                      h("span", { class: "ui-afc__who" }, [
                        h("span", { class: "ui-afc__name", dir: "auto" }, agent.name),
                        h(
                          "span",
                          {
                            class: "ui-afc__step",
                            dir: "auto",
                            title: step ?? "",
                            key: step ?? "",
                          },
                          [step],
                        ),
                      ]),
                      h("span", { class: "ui-afc__track", "aria-hidden": "true" }, [
                        h("span", { class: "ui-afc__fill", style: { width: `${share}%` } }),
                      ]),
                      h("span", { class: "ui-afc__count" }, [
                        `${formatCount(agent.done)}/${formatCount(agent.total)}`,
                      ]),
                      h(
                        "span",
                        {
                          class: "ui-afc__found",
                          "aria-label": `${formatCount(counts.crit)} critical, ${formatCount(
                            counts.warn,
                          )} ${counts.warn === 1 ? "warning" : "warnings"}`,
                        },
                        [
                          h(
                            "span",
                            {
                              "data-severity": "critical",
                              "data-zero": counts.crit === 0 ? "true" : undefined,
                            },
                            [
                              h(Mark, { severity: "critical" }),
                              h("b", null, counts.crit > 999 ? "999+" : formatCount(counts.crit)),
                            ],
                          ),
                          h(
                            "span",
                            {
                              "data-severity": "warning",
                              "data-zero": counts.warn === 0 ? "true" : undefined,
                            },
                            [
                              h(Mark, { severity: "warning" }),
                              h("b", null, counts.warn > 999 ? "999+" : formatCount(counts.warn)),
                            ],
                          ),
                        ],
                      ),
                    ],
                  ),
                ]);
              }),
            ]),
            h("div", { class: "ui-afc__feed-head" }, [
              h("span", { class: "ui-afc__label" }, "Latest findings"),
              filteredAgent.value
                ? h(
                    Button,
                    {
                      unstyled: true,
                      type: "button",
                      className: "ui-afc__chip",
                      "aria-label": `Show all agents (now only ${filteredAgent.value.name})`,
                      title: filteredAgent.value.name,
                      onClick: () => {
                        only.value = null;
                      },
                    },
                    () => [
                      h("span", { class: "ui-afc__chip-name" }, filteredAgent.value!.name),
                      h(
                        "svg",
                        { width: "10", height: "10", viewBox: "0 0 10 10", "aria-hidden": "true" },
                        [
                          h("path", {
                            d: "M2.5 2.5l5 5M7.5 2.5l-5 5",
                            stroke: "currentColor",
                            "stroke-width": "1.4",
                            "stroke-linecap": "round",
                          }),
                        ],
                      ),
                    ],
                  )
                : null,
            ]),
            h(
              "ol",
              {
                class: "ui-afc__feed",
                "aria-live": "polite",
                style: withVars({
                  "--ui-afc-shown": Math.max(1, Math.min(feed.value.length, shownRows.value)),
                }),
              },
              [
                feed.value.length === 0
                  ? h("li", { class: "ui-afc__empty" }, "Nothing found yet")
                  : null,
                ...feed.value.map((item, index) => {
                  const agent = agentById.value.get(item.agentId);
                  const out = index >= shownRows.value;
                  return h(
                    "li",
                    {
                      key: item.key,
                      class: "ui-afc__slot",
                      "data-out": out ? "" : undefined,
                      "aria-hidden": out ? "true" : undefined,
                      style: { transform: `translateY(${index * ROW}px)` },
                    },
                    [
                      h(
                        Button,
                        {
                          unstyled: true,
                          type: "button",
                          className: "ui-afc__finding",
                          tabindex: out ? -1 : 0,
                          onClick: () => props.onOpen?.(item.src),
                        },
                        () => [
                          h("span", { class: "ui-afc__in" }, [
                            h(Mark, { severity: item.severity }),
                            h("span", { class: "ui-afc__sr" }, [`${WORD[item.severity]}: `]),
                            h(
                              "span",
                              {
                                class: "ui-afc__ftitle",
                                dir: "auto",
                                title: item.title,
                              },
                              [item.title],
                            ),
                            h(
                              "span",
                              {
                                class: "ui-afc__meta",
                                title:
                                  [agent?.name, item.location].filter(Boolean).join(" · ") ||
                                  undefined,
                              },
                              [
                                agent
                                  ? h("span", { class: "ui-afc__who-name" }, [agent.name])
                                  : null,
                                agent && item.location
                                  ? h("span", { class: "ui-afc__dot" }, "·")
                                  : null,
                                item.location ? h("code", null, item.location) : null,
                              ],
                            ),
                            h("span", { class: "ui-afc__time" }, [atLabel(item.at, clock())]),
                          ]),
                        ],
                      ),
                    ],
                  );
                }),
              ],
            ),
          ]),
        ],
      );
    };
  },
});
