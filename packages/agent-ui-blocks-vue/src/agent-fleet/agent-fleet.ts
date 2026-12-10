import {
  Fragment,
  computed,
  defineComponent,
  getCurrentInstance,
  h,
  onMounted,
  onScopeDispose,
  onUpdated,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount, formatDuration } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import { PoolMark, SparkIcon, StatusGlyph } from "./agent-fleet-icons";
import "@danzatsu/agent-ui-core/css/agent-fleet/agent-fleet.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Popover, PopoverContent } from "@danzatsu/agent-ui-vue/popover";

export type PoolStatus = "queued" | "running" | "waiting" | "done" | "failed" | "stopped";
export type PoolResolveAction = "approve" | "reject" | "retry" | "dismiss";
export type PoolStepStatus =
  | "queued"
  | "running"
  | "waiting"
  | "done"
  | "failed"
  | "stopped"
  | "skipped";

export interface PoolStep {
  title: string;
  status?: PoolStepStatus;
  tool?: string;
  took?: number;
}

export interface PoolAgent {
  id: string;
  name: string;
  task: string;
  model?: string;
  avatar?: VNode | string | number | null;
  tools?: readonly string[];
  status: PoolStatus;
  steps?: readonly PoolStep[];
  cost?: number;
  started?: number;
  ended?: number;
  ask?: string;
  error?: string;
  children?: readonly PoolAgent[];
}

export interface AgentFleetProps {
  agents: readonly PoolAgent[];
  open?: string | null;
  defaultOpen?: string | null;
  onOpenChange?: (id: string | null) => void;
  onResolve?: (agent: PoolAgent, action: PoolResolveAction) => void;
  onSelect?: (agent: PoolAgent) => void;
  now?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  highlight?: string;
  className?: string;
}

const STATUS_LABEL: Record<PoolStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
  stopped: "Stopped",
};

const STEP_LABEL: Record<PoolStepStatus, string> = {
  queued: "Queued",
  running: "Running",
  waiting: "Needs you",
  done: "Done",
  failed: "Failed",
  stopped: "Skipped",
  skipped: "Skipped",
};

const MAIN_W = 288;
const GAP = 56;
const CARD_W = 240;
const INDENT = 32;
const EXIT_BASE = 220;
const EXIT_STAGGER = 50;
const MAX_STAGGER = 8;
const STAGGER_MS = 50;
const CARD_DELAY = 90;
const CENTER_MS = 420;
const STEP_STAGGER = 30;
const STEP_DELAY = 60;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

function costText(amount: number): string {
  if (!Number.isFinite(amount)) return "$0.00";
  if (amount < 0) return `-${costText(-amount)}`;
  if (amount > 0 && amount < 0.005) return "<$0.01";
  return `$${amount < 10 ? amount.toFixed(2) : Math.round(amount).toLocaleString("en-US")}`;
}

function initialsOf(name: string): string {
  return name
    .split(/\s+/)
    .map((word) => Array.from(word.replace(/^[^\p{L}\p{N}]+/u, ""))[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function childrenOf(agent: PoolAgent): readonly PoolAgent[] {
  return agent.children ?? [];
}

function descendantsOf(agent: PoolAgent, out: PoolAgent[] = []): PoolAgent[] {
  for (const child of childrenOf(agent)) {
    out.push(child);
    descendantsOf(child, out);
  }
  return out;
}

function flattenOf(agent: PoolAgent, out: PoolAgent[] = []): PoolAgent[] {
  out.push(agent);
  return descendantsOf(agent, out);
}

function branchCost(agent: PoolAgent): number {
  let total = agent.cost ?? 0;
  for (const child of childrenOf(agent)) total += branchCost(child);
  return total;
}

function mutedStatus(status: PoolStatus): boolean {
  return status === "queued" || status === "stopped";
}

function exitMs(count: number): number {
  return EXIT_BASE + Math.min(Math.max(0, count - 1), MAX_STAGGER) * EXIT_STAGGER;
}

function maxDepthOf(agent: PoolAgent): number {
  let depth = 0;
  const walk = (node: PoolAgent, level: number) => {
    depth = Math.max(depth, level);
    for (const child of childrenOf(node)) walk(child, level + 1);
  };
  walk(agent, 0);
  return depth;
}

function prefersReduced(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function pathTo(agent: PoolAgent, id: string, track: string[]): string[] | null {
  if (agent.id === id) return [...track, agent.id];
  for (const child of childrenOf(agent)) {
    const hit = pathTo(child, id, [...track, agent.id]);
    if (hit) return hit;
  }
  return null;
}

type PhraseKind = "waiting" | "failed" | "running";

interface Phrase {
  text: string;
  kind?: PhraseKind;
}

/** The most urgent thing first: needs you, then failed, then running, then done. */
function phraseOf(agent: PoolAgent): Phrase {
  const subs = descendantsOf(agent);
  if (subs.length === 0) return { text: "No sub-agents" };
  let needs = 0;
  let failed = 0;
  let running = 0;
  let done = 0;
  for (const sub of subs) {
    if (sub.status === "waiting") needs += 1;
    if (sub.status === "failed") failed += 1;
    if (sub.status === "running") running += 1;
    if (sub.status === "done") done += 1;
  }
  if (needs > 0) return { text: `${formatCount(needs)} needs you`, kind: "waiting" };
  if (failed > 0) return { text: `${formatCount(failed)} failed`, kind: "failed" };
  if (running > 0) {
    return { text: `${formatCount(running)}/${formatCount(subs.length)} running`, kind: "running" };
  }
  if (done === subs.length) {
    return { text: subs.length === 1 ? "Done" : `All ${formatCount(subs.length)} done` };
  }
  return { text: subs.length === 1 ? "1 sub-agent" : `${formatCount(subs.length)} sub-agents` };
}

/** Share of the branch that is through — the pie inside the ring. */
function shareOf(agent: PoolAgent): number {
  const subs = descendantsOf(agent);
  if (subs.length === 0) return 0;
  let through = 0;
  for (const sub of subs) {
    if (sub.status === "done" || sub.status === "failed" || sub.status === "stopped") through += 1;
  }
  return through / subs.length;
}

function ToolMarks(props: { tools: readonly string[] }) {
  if (props.tools.length === 0) return null;
  const shown = props.tools.length > 4 ? props.tools.slice(0, 3) : props.tools;
  const overflow = props.tools.length > 4 ? props.tools.length - 3 : 0;
  return h("span", { class: "ui-agfc__tools", "aria-hidden": "true" }, [
    shown.map((tool, index) =>
      h("span", { class: "ui-agfc__tool", key: `${tool}:${index}` }, [h(PoolMark, { name: tool })]),
    ),
    overflow > 0 ? h("span", { class: "ui-agfc__tool ui-agfc__tool--more" }, `+${overflow}`) : null,
  ]);
}

function CardHead(props: { agent: PoolAgent }) {
  return h("span", { class: "ui-agfc__top" }, [
    h(
      "span",
      {
        class: "ui-agfc__avatar",
        "data-logo": props.agent.avatar ? "" : undefined,
      },
      [props.agent.avatar ?? initialsOf(props.agent.name)],
    ),
    h("span", { class: "ui-agfc__who" }, [
      h("span", { class: "ui-agfc__name", dir: "auto", title: props.agent.name }, props.agent.name),
      props.agent.model
        ? h("span", { class: "ui-agfc__model", title: props.agent.model }, props.agent.model)
        : null,
    ]),
    h("span", { class: "ui-agfc__status", "data-status": props.agent.status }, [
      StatusGlyph({ status: props.agent.status }),
      STATUS_LABEL[props.agent.status],
    ]),
  ]);
}

interface CostProps {
  agent: PoolAgent;
  now: number;
  renderCost: (amount: number) => string;
}

function CostLine(props: CostProps) {
  const live = flattenOf(props.agent).some((node) => node.status === "running");
  const until =
    props.agent.ended ??
    (props.agent.status === "running" || props.agent.status === "waiting"
      ? undefined
      : props.agent.started);
  return h(
    "span",
    {
      class: "ui-agfc__cost",
      title: childrenOf(props.agent).length > 0 ? "With its sub-agents" : undefined,
    },
    [
      h(
        "span",
        { class: "ui-agfc__amount", "data-live": live ? "" : undefined },
        props.renderCost(branchCost(props.agent)),
      ),
      props.agent.started !== undefined
        ? h(
            "span",
            { class: "ui-agfc__time" },
            ` · ${formatDuration((until ?? props.now) - props.agent.started)}`,
          )
        : null,
    ],
  );
}

interface SubCardProps {
  agent: PoolAgent;
  now: number;
  renderCost: (amount: number) => string;
  leaving: boolean;
  faded: string | undefined;
  delay: number;
  windowId: string | null;
  keyboardOpen: boolean;
  onOpenWindow: (agent: PoolAgent, keyboard: boolean, force?: boolean) => void;
  onResolve?: (agent: PoolAgent, action: PoolResolveAction) => void;
  onSelect?: (agent: PoolAgent) => void;
  register: (id: string, element: HTMLDivElement | null) => void;
  surfaceOf: (id: string) => HTMLDivElement | null;
}

function SubCard(props: SubCardProps) {
  const steps = props.agent.steps ?? [];
  const status = props.agent.status;
  const waiting = status === "waiting";
  const canResolve = Boolean(props.onResolve) && (waiting || status === "failed");
  const hasWindow = steps.length > 0 || canResolve;
  const clickable = !props.leaving && (Boolean(props.onSelect) || hasWindow);
  const windowOpen = props.windowId === props.agent.id && !props.leaving;

  const toggle = (keyboard: boolean) => {
    props.onSelect?.(props.agent);
    if (hasWindow) props.onOpenWindow(props.agent, keyboard);
  };

  const doneCount = steps.filter((step) => (step.status ?? "done") === "done").length;

  const askNodes = canResolve
    ? [
        h("div", { class: "ui-agfc__ask" }, [
          h("span", { class: "ui-agfc__ask-label" }, waiting ? "Needs your answer" : "Failed"),
          h(
            "p",
            { class: "ui-agfc__ask-text", dir: "auto" },
            (waiting ? props.agent.ask : props.agent.error) ??
              (waiting ? "It waits for your go-ahead." : "It stopped with an error."),
          ),
          h("span", { class: "ui-agfc__ask-actions" }, [
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-agfc__btn",
                onClick: () => props.onResolve?.(props.agent, waiting ? "reject" : "dismiss"),
              },
              () => (waiting ? "Reject" : "Dismiss"),
            ),
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-agfc__btn ui-agfc__btn--primary",
                onClick: () => props.onResolve?.(props.agent, waiting ? "approve" : "retry"),
              },
              () => (waiting ? "Approve" : "Retry"),
            ),
          ]),
        ]),
      ]
    : [];

  const stepNodes =
    steps.length > 0
      ? [
          h("div", { class: "ui-agfc__pop-head" }, [
            h("span", {}, "Tasks"),
            h("span", {}, `${formatCount(doneCount)}/${formatCount(steps.length)} done`),
          ]),
          h(
            "ol",
            { class: "ui-agfc__steps" },
            steps.map((step, index) => {
              const stepStatus = step.status ?? "done";
              return h(
                "li",
                {
                  class: "ui-agfc__step",
                  key: `${step.title}:${index}`,
                  "data-status": stepStatus,
                  style: {
                    animationDelay: `${STEP_DELAY + Math.min(index, MAX_STAGGER) * STEP_STAGGER}ms`,
                  },
                },
                [
                  step.tool
                    ? h("span", { class: "ui-agfc__tool", "aria-hidden": "true" }, [
                        h(PoolMark, { name: step.tool }),
                      ])
                    : null,
                  h(
                    "span",
                    { class: "ui-agfc__step-title", dir: "auto", title: step.title },
                    step.title,
                  ),
                  h("span", { class: "ui-agfc__step-end" }, [
                    stepStatus === "done"
                      ? [
                          h("span", { class: "ui-agfc__sr" }, "Done, "),
                          step.took === undefined ? "Done" : formatDuration(step.took),
                        ]
                      : stepStatus === "running"
                        ? h("span", { class: "ui-agfc__amount", "data-live": "" }, "Running")
                        : stepStatus === "stopped"
                          ? "Skipped"
                          : STEP_LABEL[stepStatus],
                  ]),
                ],
              );
            }),
          ),
        ]
      : [];

  const contentNode = windowOpen
    ? h(
        PopoverContent,
        {
          unstyled: true,
          inline: true,
          className: "ui-agfc__pop",
          role: "dialog",
          "aria-label": canResolve
            ? `${props.agent.name}: ${STATUS_LABEL[status]}`
            : `Tasks of ${props.agent.name}`,
          onClick: (event: MouseEvent) => event.stopPropagation(),
          initialFocus: (props.keyboardOpen ? "auto" : "none") as never,
          finalFocus: (() => props.surfaceOf(props.agent.id)) as never,
        },
        {
          default: () => [...askNodes, ...stepNodes],
          render: ({
            props: partProps,
            children,
          }: {
            props: Record<string, unknown>;
            children: unknown;
          }) => h("div", partProps, children as never),
        },
      )
    : null;

  return h(
    Popover,
    {
      open: windowOpen,
      onOpenChange: (open: boolean) => {
        if (!open) props.onOpenWindow(props.agent, false);
      },
    },
    () =>
      h(
        "div",
        {
          class: "ui-agfc__sub",
          ref: (element: unknown) => {
            const el = element as HTMLDivElement | null;
            props.register(props.agent.id, el);
          },
          "data-status": status,
          "data-faded": props.faded,
          "data-leaving": props.leaving ? "" : undefined,
          "data-popped": windowOpen ? "" : undefined,
          "data-clickable": clickable ? "" : undefined,
          tabindex: clickable ? 0 : undefined,
          "aria-haspopup": hasWindow ? "dialog" : undefined,
          "aria-expanded": hasWindow ? windowOpen : undefined,
          onClick: clickable ? () => toggle(false) : undefined,
          onKeydown: clickable
            ? (event: KeyboardEvent) => {
                if (event.target !== event.currentTarget) return;
                if (event.key !== "Enter" && event.key !== " ") return;
                event.preventDefault();
                toggle(true);
              }
            : undefined,
          style: { animationDelay: `${props.leaving ? props.delay : props.delay + CARD_DELAY}ms` },
        },
        [
          CardHead({ agent: props.agent }),
          h("span", { class: "ui-agfc__task", title: props.agent.task }, [
            ToolMarks({ tools: props.agent.tools ?? [] }),
            h("span", { class: "ui-agfc__task-text", dir: "auto" }, props.agent.task),
          ]),
          h("div", { class: "ui-agfc__meta" }, [
            CostLine({ agent: props.agent, now: props.now, renderCost: props.renderCost }),
            canResolve
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-agfc__review",
                    tabindex: -1,
                    "aria-hidden": "true",
                    onClick: (event: MouseEvent) => {
                      event.stopPropagation();
                      props.onOpenWindow(props.agent, false, true);
                    },
                  },
                  () => (waiting ? "Answer" : "Resolve"),
                )
              : steps.length > 0
                ? h(
                    "span",
                    { class: "ui-agfc__count" },
                    steps.length === 1 ? "1 task" : `${formatCount(steps.length)} tasks`,
                  )
                : null,
          ]),
          contentNode,
        ],
      ),
  );
}

interface HangProps {
  agent: PoolAgent;
  now: number;
  renderCost: (amount: number) => string;
  leaving: boolean;
  fadedOf: (id: string) => string | undefined;
  enteringDelayOf: (id: string) => number;
  leavingDelayOf: (id: string) => number;
  windowId: string | null;
  keyboardOpen: boolean;
  onOpenWindow: (agent: PoolAgent, keyboard: boolean, force?: boolean) => void;
  onResolve?: (agent: PoolAgent, action: PoolResolveAction) => void;
  onSelect?: (agent: PoolAgent) => void;
  register: (id: string, element: HTMLDivElement | null) => void;
  surfaceOf: (id: string) => HTMLDivElement | null;
}

function Hang(props: HangProps) {
  const kids = childrenOf(props.agent);
  return h(
    "div",
    {
      class: "ui-agfc__hang",
      role: "treeitem",
      "aria-expanded": kids.length > 0 ? true : undefined,
      "aria-label": `${props.agent.name}: ${STATUS_LABEL[props.agent.status]}`,
    },
    [
      h(SubCard, {
        agent: props.agent,
        now: props.now,
        renderCost: props.renderCost,
        leaving: props.leaving,
        faded: props.fadedOf(props.agent.id),
        delay: props.leaving
          ? props.leavingDelayOf(props.agent.id)
          : props.enteringDelayOf(props.agent.id),
        windowId: props.windowId,
        keyboardOpen: props.keyboardOpen,
        onOpenWindow: props.onOpenWindow,
        onResolve: props.onResolve,
        onSelect: props.onSelect,
        register: props.register,
        surfaceOf: props.surfaceOf,
      }),
      kids.length > 0
        ? h(
            "div",
            { class: "ui-agfc__below", role: "group" },
            kids.map((child) =>
              h(Hang, {
                key: child.id,
                ...props,
                agent: child,
              }),
            ),
          )
        : null,
    ],
  );
}

interface BranchProps {
  agent: PoolAgent;
  exit: number;
  leaving: boolean;
  now: number;
  renderCost: (amount: number) => string;
  treeId: string;
  fadedOf: (id: string) => string | undefined;
  enteringDelayOf: (id: string) => number;
  leavingDelayOf: (id: string) => number;
  windowId: string | null;
  keyboardOpen: boolean;
  onOpenWindow: (agent: PoolAgent, keyboard: boolean, force?: boolean) => void;
  onResolve?: (agent: PoolAgent, action: PoolResolveAction) => void;
  onSelect?: (agent: PoolAgent) => void;
  register: (id: string, element: HTMLDivElement | null) => void;
  surfaceOf: (id: string) => HTMLDivElement | null;
  branchRef: (element: HTMLDivElement | null) => void;
}

function Branch(props: BranchProps) {
  const kids = childrenOf(props.agent);
  return h(
    "div",
    {
      class: "ui-agfc__branch",
      ref: (element: unknown) => props.branchRef(element as HTMLDivElement | null),
      id: props.treeId,
      role: "tree",
      "aria-label": `Sub-agents of ${props.agent.name}`,
      "data-leaving": props.leaving ? "" : undefined,
      style: withVars({ "--ui-agfc-exit": `${props.exit}ms` }),
      onAnimationend: (event: AnimationEvent) => {
        if (event.target === event.currentTarget && !props.leaving) {
          (event.currentTarget as HTMLElement).dataset.settled = "";
        }
      },
    },
    [
      h("div", { class: "ui-agfc__branch-in" }, [
        kids.length > 0
          ? kids.map((child) =>
              h(Hang, {
                key: child.id,
                ...props,
                agent: child,
              }),
            )
          : h("p", { class: "ui-agfc__empty" }, "No sub-agents yet"),
      ]),
    ],
  );
}

interface Link {
  id: string;
  d: string;
  muted: boolean;
}

interface Dot {
  id: string;
  at: readonly [number, number];
  muted: boolean;
}

interface Geometry {
  key: string | null;
  links: Link[];
  dots: Dot[];
  w: number;
  h: number;
}

interface DelayBook {
  key: string | null;
  values: Map<string, number>;
  settled: boolean;
}

const NO_GEOMETRY: Geometry = { key: null, links: [], dots: [], w: 0, h: 0 };

const unwrapElement = (value: unknown): HTMLElement | null => {
  if (!value) return null;
  const candidate = value as { $el?: unknown };
  const element = (candidate.$el ?? value) as HTMLElement | undefined;
  return element && typeof (element as HTMLElement).nodeType === "number" ? element : null;
};

export const AgentFleet = defineComponent({
  name: "AgentFleet",
  inheritAttrs: false,
  props: {
    agents: { type: Array as PropType<readonly PoolAgent[]>, required: true },
    open: { type: String as PropType<string | null>, default: undefined },
    defaultOpen: { type: String as PropType<string | null>, default: undefined },
    onOpenChange: {
      type: Function as PropType<(id: string | null) => void>,
      default: undefined,
    },
    onResolve: {
      type: Function as PropType<(agent: PoolAgent, action: PoolResolveAction) => void>,
      default: undefined,
    },
    onSelect: {
      type: Function as PropType<(agent: PoolAgent) => void>,
      default: undefined,
    },
    now: { type: Number, default: undefined },
    renderCost: {
      type: Function as PropType<(amount: number) => string>,
      default: undefined,
    },
    title: { type: String, default: "Agents" },
    highlight: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const uid = useId();
    const firstId = props.agents[0]?.id ?? null;
    const [open, setOpen] = useChange<string | null>(
      () => props.open,
      props.defaultOpen === undefined ? firstId : props.defaultOpen,
      (next) => props.onOpenChange?.(next),
    );

    const highlightPath = computed(() =>
      props.highlight
        ? props.agents.reduce<string[] | null>(
            (found, agent) => found ?? pathTo(agent, props.highlight!, []),
            null,
          )
        : null,
    );
    const highlightRoot = computed(() =>
      props.highlight
        ? props.agents.find((agent) => pathTo(agent, props.highlight ?? "", []))
        : undefined,
    );
    const fadedOf = (id: string): string | undefined =>
      highlightRoot.value && !highlightPath.value?.includes(id) ? "" : undefined;
    const wantedOpen = computed(() => (highlightRoot.value ? highlightRoot.value.id : open()));

    const committedId = shallowRef<string | null>(wantedOpen.value);
    const leaving = shallowRef(false);
    const windowId = shallowRef<string | null>(null);
    const keyboardOpen = shallowRef(false);
    const focusedId = shallowRef<string | null>(null);
    const wide = shallowRef(true);
    const geometry = shallowRef<Geometry>(NO_GEOMETRY);
    const delayBook = shallowRef<DelayBook>({ key: null, values: new Map(), settled: false });

    const rootRef = shallowRef<HTMLDivElement | null>(null);
    const bodyRef = shallowRef<HTMLDivElement | null>(null);
    const branchRef = shallowRef<HTMLDivElement | null>(null);
    const mainNodes = new Map<string, HTMLButtonElement>();
    const subNodes = new Map<string, HTMLDivElement>();
    const signature = { value: "" };
    const settleUntil = { value: 0 };
    const frame = { value: 0 };

    const depth = computed(() => Math.max(1, ...props.agents.map(maxDepthOf)));

    const totals = computed(() => {
      const total = { running: 0, needs: 0, subs: 0, cost: 0 };
      for (const agent of props.agents) {
        for (const node of flattenOf(agent)) {
          if (node.status === "running") total.running += 1;
          if (node.status === "waiting") total.needs += 1;
        }
        total.cost += branchCost(agent);
        total.subs += descendantsOf(agent).length;
      }
      return total;
    });
    const live = computed(() => totals.value.running > 0);
    const now = useNow(
      () => live.value,
      () => props.now,
    );

    const committed = computed(
      () => props.agents.find((agent) => agent.id === committedId.value) ?? null,
    );
    const cards = computed(() => (committed.value ? descendantsOf(committed.value) : []));
    const exit = computed(() => exitMs(cards.value.length));
    const cardIndex = computed(() => new Map(cards.value.map((card, index) => [card.id, index])));
    const enteringDelayOf = (id: string): number => {
      const index = cardIndex.value.get(id) ?? 0;
      if (delayBook.value.key !== committedId.value)
        return Math.min(index, MAX_STAGGER) * STAGGER_MS;
      const known = delayBook.value.values.get(id);
      if (known !== undefined) return known;
      return delayBook.value.settled ? 0 : Math.min(index, MAX_STAGGER) * STAGGER_MS;
    };
    const leavingDelayOf = (id: string): number =>
      Math.min(cards.value.length - 1 - (cardIndex.value.get(id) ?? 0), MAX_STAGGER) * STAGGER_MS;

    const hasFocused = computed(
      () => focusedId.value !== null && props.agents.some((agent) => agent.id === focusedId.value),
    );
    const tabStop = computed(() =>
      hasFocused.value
        ? focusedId.value
        : wantedOpen.value !== null && props.agents.some((agent) => agent.id === wantedOpen.value)
          ? wantedOpen.value
          : (props.agents[0]?.id ?? null),
    );

    const setMain = (id: string, value: unknown) => {
      const element = unwrapElement(value) as HTMLButtonElement | null;
      if (element) mainNodes.set(id, element);
      else mainNodes.delete(id);
    };

    const registerSub = (id: string, element: HTMLDivElement | null) => {
      if (element) subNodes.set(id, element);
      else subNodes.delete(id);
    };

    const setBranch = (element: HTMLDivElement | null) => {
      branchRef.value = element;
    };

    const surfaceOf = (id: string): HTMLDivElement | null => subNodes.get(id) ?? null;

    watch(
      [wantedOpen, () => committedId.value, () => cards.value.length, exit],
      ([wanted, current], _old, onCleanup) => {
        if (wanted === current) {
          leaving.value = false;
          return;
        }
        if (cards.value.length === 0 || prefersReduced()) {
          committedId.value = wanted;
          leaving.value = false;
          return;
        }
        leaving.value = true;
        const timer = window.setTimeout(() => {
          committedId.value = wanted;
          leaving.value = false;
        }, exit.value + 40);
        onCleanup(() => window.clearTimeout(timer));
      },
      { immediate: true, flush: "post" },
    );

    watch(
      [wantedOpen, () => committedId.value],
      ([wanted, current]) => {
        if (wanted === null && current === null) return;
        windowId.value = null;
        keyboardOpen.value = false;
      },
      { flush: "post" },
    );

    watch(
      [() => props.agents, () => committedId.value],
      ([, current]) => {
        const agent = props.agents.find((item) => item.id === current);
        const ids = agent ? descendantsOf(agent).map((item) => item.id) : [];
        const previous = delayBook.value;
        if (previous.key !== current) {
          const values = new Map<string, number>();
          ids.forEach((id, index) => values.set(id, Math.min(index, MAX_STAGGER) * STAGGER_MS));
          delayBook.value = { key: current, values, settled: true };
          return;
        }
        const missing = ids.filter((id) => !previous.values.has(id));
        if (missing.length === 0) {
          if (!previous.settled) delayBook.value = { ...previous, settled: true };
          return;
        }
        const values = new Map(previous.values);
        for (const id of missing) values.set(id, 0);
        delayBook.value = { key: previous.key, values, settled: true };
      },
      { immediate: true, flush: "post" },
    );

    const measure = () => {
      const body = bodyRef.value;
      const root = rootRef.value;
      if (!body || !root) return;

      const offsetOf = (element: HTMLElement) => {
        let x = 0;
        let y = 0;
        let current: HTMLElement | null = element;
        while (current && current !== body) {
          x += current.offsetLeft;
          y += current.offsetTop;
          current = current.offsetParent instanceof HTMLElement ? current.offsetParent : null;
        }
        return { x, y, w: element.offsetWidth, h: element.offsetHeight };
      };

      const style = getComputedStyle(root);
      const px = (name: string, fallback: number) => {
        const value = parseFloat(style.getPropertyValue(name));
        return Number.isFinite(value) ? value : fallback;
      };
      const threshold =
        px("--ui-agfc-main-w", MAIN_W) +
        px("--ui-agfc-gap", GAP) +
        px("--ui-agfc-card-w", CARD_W) +
        px("--ui-agfc-indent", INDENT) * (depth.value - 1);
      const isWide = root.offsetWidth >= threshold;
      if (wide.value !== isWide) wide.value = isWide;

      const agent = props.agents.find((item) => item.id === committedId.value) ?? null;
      const links: Link[] = [];
      const dots: Dot[] = [];

      if (agent) {
        const main = mainNodes.get(agent.id);
        const branch = branchRef.value;
        if (isWide && main && branch) {
          const center = main.offsetTop + main.offsetHeight / 2 - branch.offsetHeight / 2;
          const top = Math.round(
            Math.max(0, Math.min(center, body.offsetHeight - branch.offsetHeight)),
          );
          if (branch.style.marginTop !== `${top}px`) {
            const animate = branch.style.marginTop !== "" && !prefersReduced();
            branch.style.transition = animate ? `margin-top ${CENTER_MS}ms ${EASE}` : "none";
            branch.style.marginTop = `${top}px`;
            if (animate) kick(460);
          }
        } else if (branch && branch.style.marginTop !== "") {
          branch.style.transition = "none";
          branch.style.marginTop = "";
        }

        const walk = (node: PoolAgent, element: HTMLElement, top: boolean) => {
          const kids = childrenOf(node);
          if (kids.length === 0) return;
          const from = offsetOf(element);
          let anyLive = false;
          for (const kid of kids) {
            const kidElement = subNodes.get(kid.id);
            if (!kidElement) continue;
            const to = offsetOf(kidElement);
            if (!mutedStatus(kid.status)) anyLive = true;
            let d: string;
            if (top) {
              const sx = from.x + from.w;
              const sy = from.y + from.h / 2;
              const tx = to.x;
              const ty = to.y + 21;
              const dy = ty - sy;
              if (Math.abs(dy) < 1) {
                d = `M${sx} ${sy}H${tx}`;
              } else {
                const mid = Math.round(sx + (tx - sx) / 2);
                const bend = Math.max(0, Math.min(8, Math.abs(dy) / 2, (tx - sx) / 4));
                const dir = Math.sign(dy);
                d =
                  `M${sx} ${sy}H${mid - bend}` +
                  `Q${mid} ${sy} ${mid} ${sy + dir * bend}` +
                  `V${ty - dir * bend}` +
                  `Q${mid} ${ty} ${mid + bend} ${ty}` +
                  `H${tx}`;
              }
            } else {
              const sx = from.x + 21;
              const sy = from.y + from.h;
              const tx = to.x;
              const ty = to.y + 21;
              if (tx - sx < 2) {
                d = `M${sx} ${sy}V${to.y}`;
              } else {
                const bend = Math.max(0, Math.min(8, (tx - sx) / 2, (ty - sy) / 2));
                d = `M${sx} ${sy}V${ty - bend}Q${sx} ${ty} ${sx + bend} ${ty}H${tx}`;
              }
            }
            links.push({ id: kid.id, d, muted: mutedStatus(kid.status) });
            walk(kid, kidElement, false);
          }
          dots.push({
            id: node.id,
            at: [from.x + (top ? from.w : 21), from.y + (top ? from.h / 2 : from.h)],
            muted: !anyLive,
          });
        };
        if (main) walk(agent, main, isWide);
      }

      const measured = {
        key: committedId.value,
        links,
        dots,
        w: body.offsetWidth,
        h: body.offsetHeight,
      };
      const next = JSON.stringify(measured);
      if (next !== signature.value) {
        signature.value = next;
        geometry.value = measured;
      }
    };

    const kick = (duration: number) => {
      settleUntil.value = Math.max(settleUntil.value, performance.now() + duration);
      if (frame.value) return;
      const loop = () => {
        measure();
        frame.value = performance.now() < settleUntil.value ? requestAnimationFrame(loop) : 0;
      };
      frame.value = requestAnimationFrame(loop);
    };

    const instance = getCurrentInstance();
    onMounted(() => {
      measure();
      instance?.update();
      const root = rootRef.value;
      const body = bodyRef.value;
      const observer = new ResizeObserver(() => {
        measure();
      });
      if (root) observer.observe(root);
      if (body) observer.observe(body);
      onScopeDispose(() => {
        observer.disconnect();
        if (frame.value) cancelAnimationFrame(frame.value);
      });
    });
    onUpdated(() => {
      measure();
    });

    const toggleOpen = (id: string) => {
      windowId.value = null;
      setOpen(wantedOpen.value === id ? null : id);
    };

    const moveFocus = (event: KeyboardEvent, index: number) => {
      const step =
        event.key === "ArrowDown"
          ? 1
          : event.key === "ArrowUp"
            ? -1
            : event.key === "Home"
              ? -index
              : event.key === "End"
                ? props.agents.length - 1 - index
                : 0;
      if (
        event.key !== "ArrowDown" &&
        event.key !== "ArrowUp" &&
        event.key !== "Home" &&
        event.key !== "End"
      ) {
        return;
      }
      const target = props.agents[index + step];
      if (!target || step === 0) return;
      event.preventDefault();
      mainNodes.get(target.id)?.focus();
    };

    const openWindow = (agent: PoolAgent, keyboard: boolean, force = false) => {
      keyboardOpen.value = keyboard;
      windowId.value = force ? agent.id : windowId.value === agent.id ? null : agent.id;
    };

    const renderCost = (amount: number) => (props.renderCost ?? costText)(amount);

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const subtitle =
        totals.value.subs > 0
          ? totals.value.subs === 1
            ? " / 1 sub-agent"
            : ` / ${formatCount(totals.value.subs)} sub-agents`
          : "";
      const treeId = `${uid}-tree`;

      const branchNode = (agent: PoolAgent, tree: string) =>
        h(Branch, {
          agent,
          exit: exit.value,
          leaving: leaving.value,
          now: now(),
          renderCost,
          treeId: tree,
          fadedOf,
          enteringDelayOf,
          leavingDelayOf,
          windowId: windowId.value,
          keyboardOpen: keyboardOpen.value,
          onOpenWindow: openWindow,
          onResolve: props.onResolve,
          onSelect: props.onSelect,
          register: registerSub,
          surfaceOf,
          branchRef: setBranch,
        });

      const agentNodes = props.agents.map((agent, index) => {
        const isOpen = agent.id === wantedOpen.value;
        const phrase = phraseOf(agent);
        const share = shareOf(agent);
        const hasSubs = childrenOf(agent).length > 0;
        const main = h(
          Button,
          {
            unstyled: true,
            type: "button",
            className: "ui-agfc__main",
            ref: (value: unknown) => setMain(agent.id, value),
            "data-status": agent.status,
            "data-faded": fadedOf(agent.id),
            "data-open": isOpen ? "" : undefined,
            "aria-expanded": isOpen,
            "aria-controls": agent.id === committedId.value ? treeId : undefined,
            tabindex: agent.id === tabStop.value ? 0 : -1,
            onClick: () => toggleOpen(agent.id),
            onKeydown: (event: KeyboardEvent) => moveFocus(event, index),
            onFocus: () => {
              focusedId.value = agent.id;
            },
          },
          () => [
            CardHead({ agent }),
            h("span", { class: "ui-agfc__task", title: agent.task }, [
              ToolMarks({ tools: agent.tools ?? [] }),
              h("span", { class: "ui-agfc__task-text", dir: "auto" }, agent.task),
            ]),
            h("span", { class: "ui-agfc__foot" }, [
              h("span", { class: "ui-agfc__say", "data-kind": phrase.kind }, [
                hasSubs
                  ? h(
                      "svg",
                      {
                        class: "ui-agfc__ring",
                        width: "10",
                        height: "10",
                        viewBox: "0 0 12 12",
                        "aria-hidden": "true",
                      },
                      [
                        h("circle", {
                          cx: "6",
                          cy: "6",
                          r: "5.25",
                          class: "ui-agfc__ring-edge",
                        }),
                        h("circle", {
                          cx: "6",
                          cy: "6",
                          r: "1.75",
                          pathLength: 1,
                          class: "ui-agfc__ring-pie",
                          style: { strokeDashoffset: Math.max(0, 1 - share) },
                        }),
                      ],
                    )
                  : null,
                h("span", { class: "ui-agfc__say-text" }, phrase.text),
              ]),
              CostLine({ agent, now: now(), renderCost }),
            ]),
          ],
        );
        const inline =
          !wide.value && agent.id === committedId.value && committed.value
            ? branchNode(committed.value, treeId)
            : null;
        return h(Fragment, { key: agent.id }, [main, inline]);
      });

      return h(
        "div",
        {
          class: cn("ui-agfc", props.className, attrClass as string | undefined),
          ref: rootRef,
          "data-wide": wide.value ? "" : undefined,
          style: withVars({ "--ui-agfc-depth": depth.value }),
          ...rest,
        },
        [
          h("header", { class: "ui-agfc__bar" }, [
            h("span", { class: "ui-agfc__spark" }, [SparkIcon()]),
            h("span", { class: "ui-agfc__title", dir: "auto", title: props.title }, props.title),
            h("span", { class: "ui-agfc__sum", "aria-live": "polite" }, [
              h("span", {}, [
                props.agents.length === 1
                  ? "1 agent"
                  : `${formatCount(props.agents.length)} agents`,
                subtitle,
              ]),
              totals.value.running > 0
                ? h("span", {}, `${formatCount(totals.value.running)} running`)
                : null,
              totals.value.needs > 0
                ? h("span", {}, `${formatCount(totals.value.needs)} needs you`)
                : null,
              h("span", { class: "ui-agfc__sum-cost" }, [
                h(
                  "span",
                  { class: "ui-agfc__amount", "data-live": live.value ? "" : undefined },
                  renderCost(totals.value.cost),
                ),
              ]),
            ]),
          ]),
          h(
            "div",
            { class: "ui-agfc__body", ref: bodyRef, "data-pop": windowId.value ? "" : undefined },
            [
              h(
                "svg",
                {
                  class: "ui-agfc__links",
                  width: geometry.value.w,
                  height: geometry.value.h,
                  "aria-hidden": "true",
                },
                [
                  geometry.value.key === committedId.value
                    ? geometry.value.links.map((link) => {
                        const delayed = enteringDelayOf(link.id);
                        return h("path", {
                          key: `${geometry.value.key}:${link.id}`,
                          d: link.d,
                          pathLength: 1,
                          class: "ui-agfc__link",
                          "data-muted": link.muted ? "" : undefined,
                          "data-leaving": leaving.value ? "" : undefined,
                          style: {
                            animationDelay: `${leaving.value ? leavingDelayOf(link.id) : delayed}ms`,
                          },
                        });
                      })
                    : null,
                ],
              ),
              h(
                "div",
                { class: "ui-agfc__list", "data-picked": wantedOpen.value ? "" : undefined },
                [
                  props.agents.length === 0
                    ? h("p", { class: "ui-agfc__none" }, "No agents at work")
                    : null,
                  agentNodes,
                ],
              ),
              wide.value
                ? h("div", { class: "ui-agfc__side" }, [
                    committed.value ? branchNode(committed.value, treeId) : null,
                  ])
                : null,
              h(
                "svg",
                {
                  class: "ui-agfc__links ui-agfc__dots",
                  width: geometry.value.w,
                  height: geometry.value.h,
                  "aria-hidden": "true",
                },
                [
                  geometry.value.key === committedId.value
                    ? geometry.value.dots.map((dot) =>
                        h("circle", {
                          key: `${geometry.value.key}:${dot.id}`,
                          cx: dot.at[0],
                          cy: dot.at[1],
                          r: 3.25,
                          class: "ui-agfc__dot",
                          "data-muted": dot.muted ? "" : undefined,
                          "data-leaving": leaving.value ? "" : undefined,
                          style: leaving.value
                            ? { animationDelay: `${exit.value - EXIT_BASE}ms` }
                            : undefined,
                        }),
                      )
                    : null,
                ],
              ),
            ],
          ),
        ],
      );
    };
  },
});
