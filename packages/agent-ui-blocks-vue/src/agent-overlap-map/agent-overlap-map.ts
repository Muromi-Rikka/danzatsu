import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-overlap-map/agent-overlap-map.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type OverlapNode = VNode | string | number | null | undefined;

export type OverlapSeverity = "high" | "medium" | "low";

export interface OverlapPerson {
  id: string;
  name: string;
  note?: string;
}

export interface OverlapSide {
  personId: string;
  agentName: string;
  harness?: string;
}

export interface OverlapConflict {
  id: string;
  label: string;
  title: string;
  severity: OverlapSeverity;
  sides: OverlapSide[];
}

export interface OverlapHarness {
  name?: string;
  logo?: OverlapNode;
}

export interface AgentOverlapMapProps {
  people: OverlapPerson[];
  conflicts: OverlapConflict[];
  harnesses?: Record<string, OverlapHarness>;
  selectedConflictId?: string | null;
  selectedPersonId?: string | null;
  highlightedConflictId?: string | null;
  onSelectConflict?: (id: string | null) => void;
  onSelectPerson?: (id: string | null) => void;
  onHighlightConflict?: (id: string | null) => void;
  height?: number;
  title?: string;
  className?: string;
}

const SEVERITY_WORD: Record<OverlapSeverity, string> = {
  high: "Needs a decision",
  medium: "Heads-up",
  low: "Minor",
};

const NO_HARNESSES: Record<string, OverlapHarness> = {};
const FALLBACK_WIDTH = 640;
const AGENT_ROW = 44;
const BADGE_ROW = 40;
const PAD = 34;
const COLUMN = 196;

/** A stable colour per agent position, spread across the map. */
const MARK_COLOR = [
  "rgba(166, 81, 240, 0.85)",
  "var(--ui-aomc-agent)",
  "rgba(238, 62, 158, 0.78)",
  "rgba(166, 81, 240, 0.85)",
  "rgba(95, 200, 138, 0.8)",
  "rgba(242, 138, 46, 0.82)",
  "rgba(20, 179, 240, 0.8)",
  "rgba(20, 179, 240, 0.8)",
  "var(--ui-aomc-agent)",
];

interface AgentEntry {
  key: string;
  person: OverlapPerson;
  agentName: string;
  harness?: OverlapHarness;
  conflicts: OverlapConflict[];
}

/** Nine cells lit in a pattern derived from the agent, so people stay recognisable. */
function markPattern(seed: string): boolean[] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return Array.from({ length: 9 }, (_, index) => ((hash >>> (index * 3)) & 7) > 2);
}

const CELL_DELAY = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const DOT_SLOTS = CELL_DELAY.map((delay, slot) => ({ slot, delay }));

function mark(seed: string, full: boolean, animated = true): VNode[] {
  const pattern = markPattern(seed);
  return DOT_SLOTS.map(({ slot, delay }) =>
    h("i", {
      key: slot,
      "data-on": full || pattern[slot] ? "" : undefined,
      style: animated ? { animationDelay: `${delay}ms` } : undefined,
    }),
  );
}

function firstWord(name: string): string {
  for (const word of name.trim().split(/\s+/)) {
    if (/\p{L}/u.test(word)) return word;
  }
  return name.trim();
}

function severityOf(conflicts: OverlapConflict[]): OverlapSeverity {
  if (conflicts.some((entry) => entry.severity === "high")) return "high";
  if (conflicts.some((entry) => entry.severity === "medium")) return "medium";
  return "low";
}

interface ConflictCardProps {
  conflict: OverlapConflict;
  top: { top: number; up: boolean };
  left: number;
  drawerStyle: (left: number, top: number) => Record<string, string>;
  people: Map<string, OverlapPerson>;
  harnesses: Record<string, OverlapHarness>;
}

const ConflictCard = defineComponent({
  name: "OverlapConflictCard",
  props: {
    conflict: { type: Object as PropType<OverlapConflict>, required: true },
    top: { type: Object as PropType<{ top: number; up: boolean }>, required: true },
    left: { type: Number, required: true },
    drawerStyle: {
      type: Function as PropType<(left: number, top: number) => Record<string, string>>,
      required: true,
    },
    people: { type: Object as PropType<Map<string, OverlapPerson>>, required: true },
    harnesses: { type: Object as PropType<Record<string, OverlapHarness>>, required: true },
  },
  setup(props) {
    return () =>
      h(
        "div",
        {
          class: "ui-aomc__pop",
          "data-up": props.top.up ? "" : undefined,
          style: props.drawerStyle(props.left, props.top.top),
          role: "dialog",
          "aria-label": `${props.conflict.label} details`,
        },
        [
          h("div", { class: "ui-aomc__pop-head" }, [
            h("span", { class: "ui-aomc__chip", "data-severity": props.conflict.severity }, [
              props.conflict.label,
            ]),
            h("span", { class: "ui-aomc__pop-sev" }, [SEVERITY_WORD[props.conflict.severity]]),
          ]),
          h("p", { class: "ui-aomc__pop-text ui-aomc__pop-text--ink" }, props.conflict.title),
          h(
            "ul",
            { class: "ui-aomc__pop-list ui-aomc__pop-list--agents" },
            props.conflict.sides.map((side) => {
              const person = props.people.get(side.personId);
              const harness =
                side.harness === undefined ? undefined : props.harnesses[side.harness];
              return h("li", { key: `${side.personId}:${side.agentName}` }, [
                h("b", null, person?.name ?? side.personId),
                h("span", { class: "ui-aomc__tool" }, [
                  harness?.logo ? h("span", { class: "ui-aomc__logo" }, [harness.logo]) : null,
                  h("span", { dir: "auto" }, harness?.name ?? side.agentName),
                ]),
              ]);
            }),
          ),
        ],
      );
  },
});

interface AgentCardProps {
  agent: AgentEntry;
  index: number;
  total: number;
  width: number;
  narrow: boolean;
  column: number;
  mapHeight: number;
  drawerStyle: (left: number, top: number) => Record<string, string>;
  side: "left" | "right";
}

const AgentCard = defineComponent({
  name: "OverlapAgentCard",
  props: {
    agent: { type: Object as PropType<AgentEntry>, required: true },
    index: { type: Number, required: true },
    total: { type: Number, required: true },
    width: { type: Number, required: true },
    narrow: { type: Boolean, required: true },
    column: { type: Number, required: true },
    mapHeight: { type: Number, required: true },
    drawerStyle: {
      type: Function as PropType<(left: number, top: number) => Record<string, string>>,
      required: true,
    },
    side: { type: String as PropType<"left" | "right">, required: true },
  },
  setup(props) {
    return () => {
      const anchor = props.mapHeight / 2 + (props.index - (props.total - 1) / 2) * AGENT_ROW;
      const up = anchor + 150 > props.mapHeight;
      const top = up ? anchor - 16 : anchor + 16;
      const left = props.narrow
        ? 8
        : props.side === "left"
          ? props.column + 8
          : props.width - props.column - 248;
      return h(
        "div",
        {
          class: "ui-aomc__pop",
          "data-up": up ? "" : undefined,
          style: props.drawerStyle(left, top),
          role: "dialog",
          "aria-label": `${props.agent.person.name}’s ${props.agent.agentName}`,
        },
        [
          h("div", { class: "ui-aomc__pop-head" }, [
            h("span", { class: "ui-aomc__mark", "aria-hidden": "true" }, [
              ...mark(props.agent.key, false, false),
            ]),
            h("span", { class: "ui-aomc__pop-name" }, [
              h("b", null, props.agent.person.name),
              h("span", { class: "ui-aomc__tool" }, [
                props.agent.harness?.logo
                  ? h("span", { class: "ui-aomc__logo" }, [props.agent.harness.logo])
                  : null,
                h("span", { dir: "auto" }, props.agent.harness?.name ?? props.agent.agentName),
              ]),
            ]),
            h(
              "span",
              { class: "ui-aomc__chip", "data-severity": severityOf(props.agent.conflicts) },
              [
                `${props.agent.conflicts.length} overlap${props.agent.conflicts.length === 1 ? "" : "s"}`,
              ],
            ),
          ]),
          props.agent.person.note
            ? h("p", { class: "ui-aomc__pop-text" }, props.agent.person.note)
            : null,
          h(
            "ul",
            { class: "ui-aomc__pop-list" },
            props.agent.conflicts.map((conflict) =>
              h("li", { key: conflict.id }, [
                h("span", { class: "ui-aomc__chip", "data-severity": conflict.severity }, [
                  conflict.label,
                ]),
                h("span", { dir: "auto" }, conflict.title),
              ]),
            ),
          ),
        ],
      );
    };
  },
});

export const AgentOverlapMap = defineComponent({
  name: "AgentOverlapMap",
  inheritAttrs: false,
  props: {
    people: { type: Array as PropType<OverlapPerson[]>, required: true },
    conflicts: { type: Array as PropType<OverlapConflict[]>, required: true },
    harnesses: {
      type: Object as PropType<Record<string, OverlapHarness>>,
      default: () => NO_HARNESSES,
    },
    selectedConflictId: { type: String as PropType<string | null>, default: undefined },
    selectedPersonId: { type: String as PropType<string | null>, default: undefined },
    highlightedConflictId: { type: String as PropType<string | null>, default: undefined },
    onSelectConflict: {
      type: Function as PropType<(id: string | null) => void>,
      default: undefined,
    },
    onSelectPerson: { type: Function as PropType<(id: string | null) => void>, default: undefined },
    onHighlightConflict: {
      type: Function as PropType<(id: string | null) => void>,
      default: undefined,
    },
    height: { type: Number, default: undefined },
    title: { type: String, default: "Agent overlaps" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const openConflict = shallowRef<string | null>(null);
    const openPerson = shallowRef<string | null>(null);
    const hoverConflict = shallowRef<string | null>(null);
    const hoverPerson = shallowRef<string | null>(null);
    const mapWidth = shallowRef(0);

    const rootRef = shallowRef<HTMLElement | null>(null);
    const mapRef = shallowRef<HTMLElement | null>(null);
    let openerRef: HTMLElement | null = null;
    let observer: ResizeObserver | undefined;

    onBeforeUnmount(() => observer?.disconnect());

    const selectedConflict = computed(() =>
      props.selectedConflictId === undefined ? openConflict.value : props.selectedConflictId,
    );
    const selectedPerson = computed(() =>
      props.selectedPersonId === undefined ? openPerson.value : props.selectedPersonId,
    );
    const litConflict = computed(() =>
      props.highlightedConflictId === undefined ? hoverConflict.value : props.highlightedConflictId,
    );

    const personById = computed(() => new Map(props.people.map((entry) => [entry.id, entry])));

    const shown = computed(() =>
      props.conflicts.flatMap((conflict) => {
        const seen = new Set<string>();
        const sides = conflict.sides.filter((side) => {
          if (!personById.value.has(side.personId)) return false;
          const key = `${side.personId}:${side.agentName}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        return sides.length === 0 ? [] : [{ ...conflict, sides }];
      }),
    );

    const agents = computed<AgentEntry[]>(() => {
      const out: AgentEntry[] = [];
      for (const person of props.people) {
        const names = new Set<string>();
        for (const conflict of shown.value) {
          for (const side of conflict.sides) {
            if (side.personId === person.id) names.add(side.agentName);
          }
        }
        for (const agentName of [...names].toSorted((left, right) => left.localeCompare(right))) {
          const involved = shown.value.filter((conflict) =>
            conflict.sides.some(
              (side) => side.personId === person.id && side.agentName === agentName,
            ),
          );
          const harnessKey = shown.value
            .flatMap((conflict) => conflict.sides)
            .find((side) => side.personId === person.id && side.agentName === agentName)?.harness;
          out.push({
            key: `${person.id}:${agentName}`,
            person,
            agentName,
            harness: harnessKey === undefined ? undefined : props.harnesses[harnessKey],
            conflicts: involved,
          });
        }
      }
      return out;
    });

    const inSync = computed(() =>
      props.people.filter(
        (person) =>
          !shown.value.some((conflict) =>
            conflict.sides.some((side) => side.personId === person.id),
          ),
      ),
    );

    onMounted(() => {
      const node = mapRef.value;
      mapWidth.value = node?.clientWidth ?? 0;
      if (!node || typeof ResizeObserver === "undefined") return;
      observer = new ResizeObserver((entries) => {
        for (const entry of entries) mapWidth.value = entry.contentRect.width;
      });
      observer.observe(node);
    });

    const pickConflict = (id: string | null): void => {
      if (props.selectedConflictId === undefined) openConflict.value = id;
      if (id !== null) {
        if (props.selectedPersonId === undefined) openPerson.value = null;
        props.onSelectPerson?.(null);
      }
      props.onSelectConflict?.(id);
    };

    const pickPerson = (id: string | null): void => {
      if (props.selectedPersonId === undefined) openPerson.value = id;
      if (id !== null) {
        if (props.selectedConflictId === undefined) openConflict.value = null;
        props.onSelectConflict?.(null);
      }
      props.onSelectPerson?.(id);
    };

    const point = (id: string | null): void => {
      if (props.highlightedConflictId === undefined) hoverConflict.value = id;
      props.onHighlightConflict?.(id);
    };

    const closeAll = (): void => {
      if (props.selectedConflictId === undefined) openConflict.value = null;
      if (props.selectedPersonId === undefined) openPerson.value = null;
      props.onSelectConflict?.(null);
      props.onSelectPerson?.(null);
    };

    watch(
      [selectedConflict, selectedPerson],
      ([conflict, person], _previous, onCleanup) => {
        if (conflict === null && person === null) return;
        const onKey = (event: KeyboardEvent): void => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          closeAll();
          openerRef?.focus();
        };
        const onDown = (event: PointerEvent): void => {
          const target = event.target;
          if (target instanceof Node && rootRef.value?.contains(target)) return;
          closeAll();
        };
        document.addEventListener("keydown", onKey);
        document.addEventListener("pointerdown", onDown);
        onCleanup(() => {
          document.removeEventListener("keydown", onKey);
          document.removeEventListener("pointerdown", onDown);
        });
      },
      { flush: "post" },
    );

    const width = computed(() => mapWidth.value || FALLBACK_WIDTH);
    const narrow = computed(() => width.value > 0 && width.value < 560);
    const half = computed(() => Math.ceil(agents.value.length / 2));
    const leftAgents = computed(() =>
      narrow.value ? agents.value : agents.value.slice(0, half.value),
    );
    const rightAgents = computed(() => (narrow.value ? [] : agents.value.slice(half.value)));
    const columns = computed(() => Math.max(leftAgents.value.length, rightAgents.value.length));
    const badgeCount = computed(() => shown.value.length);

    const mapHeight = computed(() =>
      Math.max(
        props.height ?? 0,
        badgeCount.value > 0 ? (badgeCount.value - 1) * BADGE_ROW + PAD * 2 : 0,
        columns.value > 0 ? (columns.value - 1) * AGENT_ROW + PAD * 2 : 0,
      ),
    );

    const badgeTop = (index: number): number =>
      mapHeight.value / 2 + (index - (badgeCount.value - 1) / 2) * BADGE_ROW;
    const agentTop = (index: number, count: number): number =>
      mapHeight.value / 2 + (index - (count - 1) / 2) * AGENT_ROW;

    const selectedConflictEntry = computed(() =>
      selectedConflict.value === null
        ? undefined
        : shown.value.find((entry) => entry.id === selectedConflict.value),
    );
    const selectedAgent = computed(() =>
      selectedPerson.value === null
        ? undefined
        : agents.value.find((entry) => entry.person.id === selectedPerson.value),
    );

    const near = (agent: AgentEntry): boolean => {
      if (selectedConflictEntry.value) {
        return selectedConflictEntry.value.sides.some(
          (side) => side.personId === agent.person.id && side.agentName === agent.agentName,
        );
      }
      if (selectedPerson.value !== null) return agent.person.id === selectedPerson.value;
      if (litConflict.value !== null) {
        const entry = shown.value.find((conflict) => conflict.id === litConflict.value);
        return (
          entry?.sides.some(
            (side) => side.personId === agent.person.id && side.agentName === agent.agentName,
          ) ?? false
        );
      }
      if (hoverPerson.value !== null) return agent.person.id === hoverPerson.value;
      return false;
    };

    const mapLit = computed(() => litConflict.value !== null || hoverPerson.value !== null);

    const drawerTop = (anchor: number, minHeight: number): { top: number; up: boolean } => {
      const below = anchor + 16;
      const up = below + minHeight > mapHeight.value;
      return { top: up ? anchor - 16 : below, up };
    };

    /** Keeps a card inside the map's width. */
    const drawerStyle = (left: number, top: number): Record<string, string> => ({
      left: `${Math.max(6, Math.min(left, Math.max(6, width.value - 246)))}px`,
      top: `${top}px`,
      maxWidth: "240px",
    });

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-aomc", props.className, attrClass as string | undefined);
      return h("section", { ...rest, ref: rootRef, class: classValue, "aria-label": props.title }, [
        h("div", { class: "ui-aomc__head" }, [
          h("span", { class: "ui-aomc__title" }, [
            h("b", null, props.title),
            h("span", { class: "ui-aomc__count" }, shown.value.length),
          ]),
          shown.value.length > 0
            ? h("ul", { class: "ui-aomc__legend", "aria-label": "Severity" }, [
                h("li", null, [
                  h("i", {
                    class: "ui-aomc__dot",
                    "data-severity": "high",
                    "aria-hidden": "true",
                  }),
                  SEVERITY_WORD.high,
                ]),
                h("li", null, [
                  h("i", {
                    class: "ui-aomc__dot",
                    "data-severity": "medium",
                    "aria-hidden": "true",
                  }),
                  SEVERITY_WORD.medium,
                ]),
                h("li", null, [
                  h("i", {
                    class: "ui-aomc__dot",
                    "data-severity": "low",
                    "aria-hidden": "true",
                  }),
                  SEVERITY_WORD.low,
                ]),
              ])
            : null,
        ]),
        shown.value.length === 0
          ? h("p", { class: "ui-aomc__empty" }, [
              "No overlaps right now – everyone’s agents are in sync",
            ])
          : h(
              "div",
              {
                ref: mapRef,
                class: "ui-aomc__map",
                "data-narrow": narrow.value ? "" : undefined,
                "data-lit": mapLit.value ? "" : undefined,
                style: { height: `${mapHeight.value}px` },
              },
              [
                h(
                  "svg",
                  {
                    class: "ui-aomc__lines",
                    width: width.value,
                    height: mapHeight.value,
                    viewBox: `0 0 ${width.value} ${mapHeight.value}`,
                    "aria-hidden": "true",
                  },
                  shown.value.map((conflict, badgeIndex) => {
                    const targetY = badgeTop(badgeIndex);
                    const targetX = narrow.value ? width.value - 8 : width.value / 2;
                    return conflict.sides.map((side) => {
                      const agent = agents.value.find(
                        (entry) =>
                          entry.person.id === side.personId && entry.agentName === side.agentName,
                      );
                      if (!agent) return null;
                      const left = leftAgents.value.includes(agent);
                      const index = left
                        ? leftAgents.value.indexOf(agent)
                        : rightAgents.value.indexOf(agent);
                      const count = left ? leftAgents.value.length : rightAgents.value.length;
                      const startY = agentTop(index, count);
                      const startX = narrow.value ? COLUMN : left ? COLUMN : width.value - COLUMN;
                      const reach = targetX - startX;
                      const bend = Math.abs(reach) * 0.55;
                      const lit =
                        litConflict.value === conflict.id || hoverPerson.value === agent.person.id;
                      return h("path", {
                        key: `${conflict.id}:${side.personId}:${side.agentName}`,
                        class: "ui-aomc__line",
                        "data-severity": conflict.severity,
                        "data-lit": lit ? "" : undefined,
                        pathLength: conflict.severity === "low" ? undefined : 1,
                        d: `M${startX} ${startY} C${startX + Math.sign(reach) * bend} ${startY} ${
                          targetX - Math.sign(reach) * bend
                        } ${targetY} ${targetX} ${targetY}`,
                      });
                    });
                  }),
                ),
                ...agents.value.map((agent) => {
                  const left = leftAgents.value.includes(agent);
                  const index = left
                    ? leftAgents.value.indexOf(agent)
                    : rightAgents.value.indexOf(agent);
                  const count = left ? leftAgents.value.length : rightAgents.value.length;
                  const top = agentTop(index, count);
                  const isNear = near(agent);
                  return h(
                    Button,
                    {
                      unstyled: true,
                      key: agent.key,
                      type: "button",
                      className: "ui-aomc__agent",
                      "data-key": `a:${agent.person.id}${agent.agentName}`,
                      "data-side": left ? "left" : "right",
                      "data-lit": isNear ? "" : undefined,
                      "data-near": isNear ? "" : undefined,
                      "aria-expanded": selectedAgent.value?.key === agent.key,
                      "aria-label": `${agent.person.name}’s ${agent.agentName}, ${
                        agent.conflicts.length
                      } overlap${agent.conflicts.length === 1 ? "" : "s"}`,
                      style: {
                        left: `${left ? 0 : width.value - COLUMN}px`,
                        top: `${top}px`,
                        width: `${COLUMN}px`,
                        "--ui-aomc-m":
                          MARK_COLOR[agents.value.indexOf(agent) % MARK_COLOR.length] ??
                          "var(--ui-aomc-agent)",
                        animationDelay: `${agents.value.indexOf(agent) * 40}ms`,
                      },
                      onMouseenter: () => {
                        hoverPerson.value = agent.person.id;
                      },
                      onMouseleave: () => {
                        hoverPerson.value = null;
                      },
                      onFocusin: () => {
                        hoverPerson.value = agent.person.id;
                      },
                      onFocusout: () => {
                        hoverPerson.value = null;
                      },
                      onClick: (event: MouseEvent) => {
                        openerRef = event.currentTarget as HTMLElement;
                        pickPerson(selectedAgent.value?.key === agent.key ? null : agent.person.id);
                      },
                    },
                    () => [
                      h(
                        "span",
                        {
                          class: "ui-aomc__mark",
                          "aria-hidden": "true",
                          "data-busy": isNear ? "" : undefined,
                        },
                        mark(agent.key, false),
                      ),
                      h("span", { class: "ui-aomc__who", dir: "auto" }, [
                        firstWord(agent.person.name),
                      ]),
                      h("span", { class: "ui-aomc__tool" }, [
                        agent.harness?.logo
                          ? h("span", { class: "ui-aomc__logo" }, [agent.harness.logo])
                          : null,
                        h("span", { dir: "auto" }, agent.harness?.name ?? agent.agentName),
                      ]),
                    ],
                  );
                }),
                ...shown.value.map((conflict, index) => {
                  const top = badgeTop(index);
                  const lit =
                    litConflict.value === conflict.id ||
                    (hoverPerson.value !== null &&
                      conflict.sides.some((side) => side.personId === hoverPerson.value));
                  return h(
                    Button,
                    {
                      unstyled: true,
                      key: conflict.id,
                      type: "button",
                      className: "ui-aomc__badge",
                      "data-key": `c:${conflict.id}`,
                      "data-severity": conflict.severity,
                      "data-end": narrow.value ? "" : undefined,
                      "data-lit": lit ? "" : undefined,
                      "aria-expanded": selectedConflict.value === conflict.id,
                      "aria-label": `${conflict.label} – ${conflict.title}`,
                      style: {
                        left: narrow.value ? undefined : `${width.value / 2}px`,
                        right: narrow.value ? "0px" : undefined,
                        top: `${top}px`,
                        maxWidth: "180px",
                        animationDelay: `${160 + index * 50}ms`,
                      },
                      onMouseenter: () => {
                        point(conflict.id);
                      },
                      onMouseleave: () => {
                        point(null);
                      },
                      onFocusin: () => {
                        point(conflict.id);
                      },
                      onFocusout: () => {
                        point(null);
                      },
                      onClick: (event: MouseEvent) => {
                        openerRef = event.currentTarget as HTMLElement;
                        pickConflict(selectedConflict.value === conflict.id ? null : conflict.id);
                      },
                    },
                    () => [h("span", { dir: "auto" }, conflict.label)],
                  );
                }),
                selectedConflictEntry.value
                  ? h(ConflictCard, {
                      conflict: selectedConflictEntry.value,
                      top: drawerTop(
                        badgeTop(shown.value.indexOf(selectedConflictEntry.value)),
                        150,
                      ),
                      left: narrow.value ? width.value - 248 : width.value / 2,
                      drawerStyle,
                      people: personById.value,
                      harnesses: props.harnesses,
                    })
                  : null,
                selectedAgent.value
                  ? h(AgentCard, {
                      agent: selectedAgent.value,
                      index: agents.value.indexOf(selectedAgent.value),
                      total: agents.value.length,
                      width: width.value,
                      narrow: narrow.value,
                      column: COLUMN,
                      mapHeight: mapHeight.value,
                      drawerStyle,
                      side: leftAgents.value.includes(selectedAgent.value) ? "left" : "right",
                    })
                  : null,
              ],
            ),
        inSync.value.length > 0
          ? h("p", { class: "ui-aomc__sync" }, [
              h("span", { class: "ui-aomc__mark", "data-full": "", "aria-hidden": "true" }, [
                ...mark("sync", true),
              ]),
              h("span", null, [
                `${inSync.value.map((person) => person.name).join(", ")} ${
                  inSync.value.length === 1 ? "is" : "are"
                } in sync`,
              ]),
            ])
          : null,
      ]);
    };
  },
});
