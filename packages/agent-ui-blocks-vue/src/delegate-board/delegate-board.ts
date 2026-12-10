import {
  computed,
  defineComponent,
  h,
  onMounted,
  onUpdated,
  onScopeDispose,
  ref,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { announce } from "@ui-sdk/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import { renderCostDefault } from "@danzatsu/agent-ui-core/lib/format";
import { DbcMark, SparkMark } from "./delegate-board-icons";
import "@danzatsu/agent-ui-core/css/delegate-board/delegate-board.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type DelegateMode = "auto" | "manual";

export interface DelegateAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: VNode | string | number | null;
  current?: number;
  rate?: number;
}

export interface DelegateTask {
  id: string;
  title: string;
  estimate: number;
  tools?: string[];
  agentId?: string;
}

export interface DelegateSuggestion {
  taskId: string;
  agentId: string;
}

type Assign = (taskId: string, agentId: string | null) => void;

export interface DelegateBoardProps {
  agents: DelegateAgent[];
  tasks: DelegateTask[];
  onAssign?: (taskId: string, agentId: string | null) => void;
  mode?: DelegateMode;
  defaultMode?: DelegateMode;
  onModeChange?: (mode: DelegateMode) => void;
  suggestion?: DelegateSuggestion | null;
  now?: number;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const NO_SUGGESTION: DelegateSuggestion | null = null;
const MINUTE = 60_000;
const LONG_TASKS = 12;
const SHOWN_CHIPS = 3;
const MOVE_MS = 480;
const EASE = "cubic-bezier(0.32, 0.72, 0.24, 1)";

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function dayStart(at: number): number {
  const date = new Date(at);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

function clockWords(at: number): string {
  const date = new Date(at);
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function clockLabel(at: number, now: number): string {
  const days = Math.round((dayStart(at) - dayStart(now)) / 86_400_000);
  if (days <= 0) return clockWords(at);
  if (days < 7) {
    return `${new Date(at).toLocaleDateString("en-US", { weekday: "short" })} ${clockWords(at)}`;
  }
  return new Date(at).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function shortMinutes(minutes: number): string {
  const total = Math.round(minutes);
  if (total < 60) return `${total}m`;
  const hours = Math.floor(total / 60);
  return hours < 24
    ? `${hours}h ${String(total % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

function agentUnder(clientX: number, clientY: number): string | null {
  return (
    document
      .elementFromPoint?.(clientX, clientY)
      ?.closest("[data-agent]")
      ?.getAttribute("data-agent") ?? null
  );
}

function overPile(clientX: number, clientY: number): boolean {
  return document.elementFromPoint?.(clientX, clientY)?.closest(".ui-dbc__pile") != null;
}

function Grip(): VNode {
  return h("span", { class: "ui-dbc__grip" }, [
    h("svg", { width: "12", height: "12", viewBox: "0 0 12 12", "aria-hidden": "true" }, [
      ...[
        [4.3, 3],
        [7.7, 3],
        [4.3, 6],
        [7.7, 6],
        [4.3, 9],
        [7.7, 9],
      ].map(([cx, cy]) =>
        h("circle", { cx: String(cx), cy: String(cy), r: "0.95", fill: "currentColor" }),
      ),
    ]),
  ]);
}

function Spin(): VNode {
  return h(
    "svg",
    {
      width: "12",
      height: "12",
      viewBox: "0 0 12 12",
      "aria-hidden": "true",
      class: "ui-dbc__spin",
    },
    [
      h("circle", {
        cx: "6",
        cy: "6",
        r: "4.6",
        fill: "none",
        stroke: "currentColor",
        "stroke-opacity": "0.25",
        "stroke-width": "1.6",
      }),
      h("path", {
        d: "M6 1.4a4.6 4.6 0 0 1 4.6 4.6",
        fill: "none",
        stroke: "currentColor",
        "stroke-width": "1.6",
        "stroke-linecap": "round",
      }),
    ],
  );
}

function ToolMarks(tools: readonly string[]): VNode | null {
  if (tools.length === 0) return null;
  return h(
    "span",
    { class: "ui-dbc__tools", "aria-hidden": "true" },
    tools.map((tool) => {
      const mark = DbcMark(tool);
      if (!mark) return null;
      return h("span", { class: "ui-dbc__tool", key: tool }, [mark]);
    }),
  );
}

function TaskParts(task: DelegateTask): VNode[] {
  const tools = task.tools ?? [];
  return [
    Grip(),
    h("span", { class: "ui-dbc__task-main" }, [
      h("span", { class: "ui-dbc__task-title", dir: "auto", title: task.title }, task.title),
      h("span", { class: "ui-dbc__task-meta" }, [ToolMarks(tools), `~${task.estimate} min`]),
    ]),
  ];
}

interface DragState {
  taskId: string;
  from: "pile" | "queue";
  left: number;
  top: number;
  width: number;
}

export const DelegateBoard = defineComponent({
  name: "DelegateBoard",
  inheritAttrs: false,
  props: {
    agents: { type: Array as PropType<DelegateAgent[]>, required: true },
    tasks: { type: Array as PropType<DelegateTask[]>, required: true },
    onAssign: {
      type: Function as PropType<(taskId: string, agentId: string | null) => void>,
      default: undefined,
    },
    mode: { type: String as PropType<DelegateMode>, default: undefined },
    defaultMode: { type: String as PropType<DelegateMode>, default: "manual" },
    onModeChange: { type: Function as PropType<(mode: DelegateMode) => void>, default: undefined },
    suggestion: { type: Object as PropType<DelegateSuggestion | null>, default: NO_SUGGESTION },
    now: { type: Number, default: undefined },
    renderCost: {
      type: Function as PropType<(amount: number) => string>,
      default: renderCostDefault,
    },
    title: { type: String, default: "Delegate" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const [modeNow, setMode] = useChange<DelegateMode>(
      () => props.mode,
      props.defaultMode,
      props.onModeChange,
    );
    const clock = useNow(
      () => props.now === undefined,
      () => props.now,
    );

    const moved = ref<Record<string, string | null>>({});
    const order = ref<string[]>([]);
    const picked = ref<string | null>(null);
    const target = ref(0);
    const drag = ref<DragState | null>(null);
    const over = ref<string | null>(null);
    const log = ref("");

    const root = ref<HTMLDivElement | null>(null);
    let grip: {
      taskId: string;
      from: "pile" | "queue";
      startX: number;
      startY: number;
      offsetX: number;
      offsetY: number;
      width: number;
      moved: boolean;
    } | null = null;
    const tracks = new Map<string, HTMLElement>();
    let positions = new Map<string, DOMRect>();
    let dropRect: { id: string; rect: DOMRect } | null = null;

    const pileId = `${useId()}-pile`;
    const agentsId = `${useId()}-agents`;
    const howId = `${useId()}-how`;

    const ownerOf = (task: DelegateTask): string | null =>
      task.id in moved.value ? (moved.value[task.id] ?? null) : (task.agentId ?? null);

    const orderOf = (taskId: string): number => order.value.indexOf(taskId);

    const queueOf = (agentId: string): DelegateTask[] =>
      props.tasks
        .filter((task) => ownerOf(task) === agentId)
        .toSorted((left, right) => orderOf(left.id) - orderOf(right.id));

    const byId = (taskId: string | null | undefined): DelegateTask | undefined => {
      const task = taskId ? props.tasks.find((candidate) => candidate.id === taskId) : undefined;
      if (!task) return undefined;
      if (!(task.id in moved.value)) return task;
      return { ...task, agentId: moved.value[task.id] ?? undefined };
    };

    const signature = computed(() =>
      JSON.stringify(props.tasks.map((task) => [task.id, ownerOf(task)])),
    );
    let lastSignature = signature.value;

    const trackTask = (taskId: string, element: HTMLElement | null) => {
      if (element) {
        tracks.set(taskId, element);
        return;
      }
      const tracked = tracks.get(taskId);
      if (!tracked || !tracked.isConnected) tracks.delete(taskId);
    };

    const finishOf = (agent: DelegateAgent, extra?: DelegateTask): number => {
      const queue = queueOf(agent.id);
      const lead = agent.current ?? queue[0]?.estimate ?? 0;
      const rest = queue.slice(1).reduce((sum, task) => sum + task.estimate, 0);
      return clock() + (lead + rest + (extra?.estimate ?? 0)) * MINUTE;
    };

    const spendOf = (agent: DelegateAgent): number => {
      const minutes = queueOf(agent.id).reduce((sum, task) => sum + task.estimate, 0);
      return (agent.rate ?? 0) * minutes;
    };

    const assign: Assign = (taskId, agentId) => {
      const task = byId(taskId);
      const agent = props.agents.find((candidate) => candidate.id === agentId);
      picked.value = null;
      drag.value = null;
      over.value = null;
      if (!task) return;
      if ((task.id in moved.value ? moved.value[task.id] : (task.agentId ?? null)) === agentId) {
        dropRect = null;
        return;
      }
      order.value = [...order.value.filter((id) => id !== taskId), taskId];
      if (!props.onAssign) moved.value = { ...moved.value, [taskId]: agentId };
      const words = agent ? `${task.title} → ${agent.name}` : `${task.title} back to Unassigned`;
      log.value = words;
      announce(words);
      props.onAssign?.(taskId, agentId);
    };

    const flip = () => {
      const rootElement = root.value;
      if (!rootElement) return;
      const measured = new Map(
        [...tracks].map(([id, element]) => [id, element.getBoundingClientRect()]),
      );
      const changed = lastSignature !== signature.value;
      lastSignature = signature.value;
      const origin = dropRect;
      dropRect = null;
      if (!changed) {
        positions = measured;
        return;
      }
      if (reducedMotion() || rootElement.closest('[data-motion="off"]')) {
        positions = measured;
        return;
      }
      const scale = rootElement.offsetWidth
        ? rootElement.getBoundingClientRect().width / rootElement.offsetWidth
        : 1;
      for (const [id, element] of tracks) {
        const from = origin?.id === id ? origin.rect : positions.get(id);
        const to = measured.get(id);
        if (!from || !to || typeof element.animate !== "function") continue;
        const dx = (from.left - to.left) / scale;
        const dy = (from.top - to.top) / scale;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        const resized =
          Math.abs(from.width - to.width) > 8 || Math.abs(from.height - to.height) > 4;
        element.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)`, opacity: resized ? 0.4 : 1, zIndex: 3 },
            { transform: "none", opacity: 1, zIndex: 3 },
          ],
          { duration: MOVE_MS, easing: EASE },
        );
      }
      positions = measured;
    };

    onMounted(flip);
    onUpdated(flip);

    const liftedComputed = computed(
      () =>
        (drag.value
          ? byId(drag.value.taskId)
          : picked.value
            ? byId(picked.value)
            : byId(props.suggestion?.taskId)) ?? undefined,
    );
    const highlighted = computed(() =>
      drag.value
        ? over.value
        : picked.value
          ? (props.agents[target.value]?.id ?? null)
          : (props.suggestion?.agentId ?? null),
    );

    const autoTaskId = computed(() => props.tasks.find((task) => ownerOf(task) === null)?.id);
    const autoAgentId = computed(
      () =>
        props.agents.toSorted((left, right) => {
          const leftLoad = queueOf(left.id).length > 0 ? finishOf(left) : clock();
          const rightLoad = queueOf(right.id).length > 0 ? finishOf(right) : clock();
          return leftLoad - rightLoad;
        })[0]?.id,
    );

    watch(
      () => [modeNow(), autoTaskId.value, autoAgentId.value, drag.value] as const,
      (_, __, onCleanup) => {
        if (modeNow() !== "auto" || !autoTaskId.value || !autoAgentId.value || drag.value) return;
        const timer = setTimeout(
          () => assign(autoTaskId.value!, autoAgentId.value!),
          reducedMotion() ? 0 : 900,
        );
        onCleanup(() => clearTimeout(timer));
      },
      { flush: "post", immediate: true },
    );

    const step = (delta: number) => {
      if (props.agents.length === 0) return;
      target.value = (target.value + delta + props.agents.length) % props.agents.length;
    };

    const keys = (event: KeyboardEvent, task: DelegateTask) => {
      if (event.key === "Escape") {
        if (picked.value === null) return;
        picked.value = null;
        announce("Put back. Nothing was moved.");
        return;
      }
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        if (picked.value === task.id) {
          const agent = props.agents[target.value];
          if (agent) assign(task.id, agent.id);
        } else {
          picked.value = task.id;
          target.value = 0;
          announce(`Picked up ${task.title}. Choose an agent and press Enter.`);
        }
        return;
      }
      if (picked.value) {
        if (event.key === "ArrowDown" || event.key === "ArrowRight") {
          event.preventDefault();
          step(1);
          return;
        }
        if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
          event.preventDefault();
          step(-1);
          return;
        }
      }
      const digit = Number(event.key);
      if (Number.isInteger(digit) && digit >= 1 && digit <= props.agents.length) {
        const agent = props.agents[digit - 1];
        if (agent) {
          event.preventDefault();
          assign(task.id, agent.id);
        }
      }
    };

    const beginDrag = (event: PointerEvent, task: DelegateTask, from: "pile" | "queue") => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const element = event.currentTarget as HTMLElement;
      const box = element.getBoundingClientRect();
      grip = {
        taskId: task.id,
        from,
        startX: event.clientX,
        startY: event.clientY,
        offsetX: event.clientX - box.left,
        offsetY: event.clientY - box.top,
        width: box.width,
        moved: false,
      };

      const move = (moving: PointerEvent) => {
        const held = grip;
        if (!held) return;
        if (!held.moved) {
          if (Math.hypot(moving.clientX - held.startX, moving.clientY - held.startY) < 4) return;
          held.moved = true;
        }
        const frame = root.value?.getBoundingClientRect();
        if (!frame) return;
        drag.value = {
          taskId: held.taskId,
          from: held.from,
          left: moving.clientX - frame.left - held.offsetX,
          top: moving.clientY - frame.top - held.offsetY,
          width: held.width,
        };
        const agentId = agentUnder(moving.clientX, moving.clientY);
        over.value = agentId ?? (overPile(moving.clientX, moving.clientY) ? "pile" : null);
      };

      const end = (done: PointerEvent) => {
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
        const held = grip;
        grip = null;
        if (!held?.moved) return;
        const ghost = root.value?.querySelector(".ui-dbc__ghost");
        if (ghost) dropRect = { id: held.taskId, rect: ghost.getBoundingClientRect() };
        const agentId = agentUnder(done.clientX, done.clientY);
        const onPile = overPile(done.clientX, done.clientY);
        drag.value = null;
        over.value = null;
        if (agentId ?? onPile) assign(held.taskId, agentId);
        else dropRect = null;
      };

      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    };

    onScopeDispose(() => {
      drag.value = null;
      grip = null;
    });

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const current = modeNow();
      const now = clock();
      const totalSpend = props.agents.reduce((sum, agent) => sum + spendOf(agent), 0);
      const unassigned = props.tasks.filter((task) => ownerOf(task) === null);
      const lifted = liftedComputed.value;
      const highlightedId = highlighted.value;

      const card = (task: DelegateTask) =>
        h(
          "li",
          {
            class: "ui-dbc__task-slot",
            key: task.id,
            ref: (element: unknown) => trackTask(task.id, element as HTMLElement | null),
          },
          [
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-dbc__task",
                "data-task-id": task.id,
                "data-dragging": drag.value?.taskId === task.id ? "" : undefined,
                "data-picked":
                  picked.value === task.id || props.suggestion?.taskId === task.id ? "" : undefined,
                "aria-describedby": howId,
                onPointerdown: (event: PointerEvent) => beginDrag(event, task, "pile"),
                onKeydown: (event: KeyboardEvent) => keys(event, task),
              },
              () => TaskParts(task),
            ),
          ],
        );

      const chip = (task: DelegateTask, running: boolean) =>
        h(
          "li",
          {
            class: "ui-dbc__chip-slot",
            key: task.id,
            ref: (element: unknown) => trackTask(task.id, element as HTMLElement | null),
          },
          [
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-dbc__chip",
                "data-chip-id": task.id,
                "data-dragging": drag.value?.taskId === task.id ? "" : undefined,
                "data-running": running ? "" : undefined,
                title: `${task.title} · ~${task.estimate} min`,
                onPointerdown: (event: PointerEvent) => beginDrag(event, task, "queue"),
                onKeydown: (event: KeyboardEvent) => keys(event, task),
              },
              () => [
                running ? Spin() : ToolMarks(task.tools ?? []),
                h("span", { class: "ui-dbc__chip-title", dir: "auto" }, task.title),
              ],
            ),
          ],
        );

      return h(
        "div",
        {
          ...rest,
          class: cn("ui-dbc", props.className, attrClass as string | undefined),
          "data-dragging": drag.value ? "" : undefined,
          ref: root,
        },
        [
          h("div", { class: "ui-dbc__card" }, [
            h("header", { class: "ui-dbc__bar" }, [
              h("span", { class: "ui-dbc__spark" }, [SparkMark()]),
              h("span", { class: "ui-dbc__title", dir: "auto", title: props.title }, props.title),
              h(
                "span",
                { class: "ui-dbc__hint" },
                current === "auto"
                  ? "New tasks go to whoever is free first"
                  : "Drag a task onto an agent",
              ),
              h(
                Button,
                {
                  unstyled: true,
                  type: "button",
                  role: "switch",
                  "aria-checked": current === "auto",
                  className: "ui-dbc__auto",
                  onClick: () => {
                    const next: DelegateMode = current === "auto" ? "manual" : "auto";
                    setMode(next);
                    announce(
                      next === "auto"
                        ? "Auto on. New tasks go to whoever is free first."
                        : "Auto off.",
                    );
                  },
                },
                () => [
                  h("span", { class: "ui-dbc__auto-label" }, "Auto"),
                  h("span", { class: "ui-dbc__switch", "aria-hidden": "true" }, [h("span")]),
                ],
              ),
            ]),
            h("div", { class: "ui-dbc__body" }, [
              h(
                "section",
                {
                  class: "ui-dbc__pile",
                  "data-pile": "",
                  "aria-labelledby": pileId,
                  "data-over":
                    over.value === "pile" && drag.value?.from === "queue" ? "" : undefined,
                },
                [
                  h("h4", { class: "ui-dbc__head", id: pileId }, [
                    "Unassigned ",
                    h("span", { class: "ui-dbc__count" }, unassigned.length),
                  ]),
                  h(
                    "ul",
                    {
                      class: "ui-dbc__tasks",
                      "data-long": unassigned.length > LONG_TASKS ? "" : undefined,
                    },
                    [
                      ...unassigned.map(card),
                      unassigned.length === 0
                        ? h("li", { class: "ui-dbc__empty" }, "Everything is handed out")
                        : null,
                    ],
                  ),
                ],
              ),
              h("section", { class: "ui-dbc__agents", "aria-labelledby": agentsId }, [
                h("h4", { class: "ui-dbc__head", id: agentsId }, [
                  "Agents",
                  totalSpend > 0
                    ? h(
                        "span",
                        {
                          class: "ui-dbc__spend",
                          key: Math.round(totalSpend * 100),
                        },
                        `${props.renderCost(totalSpend)} in queues`,
                      )
                    : null,
                ]),
                h(
                  "ul",
                  { class: "ui-dbc__roster" },
                  props.agents.map((agent, position) => {
                    const tasksOf = queueOf(agent.id);
                    const shown = tasksOf.slice(0, SHOWN_CHIPS);
                    const rest = tasksOf.slice(shown.length);
                    const until = tasksOf.length > 0 ? finishOf(agent) : null;
                    const isTarget = highlightedId === agent.id;
                    const preview =
                      isTarget && lifted && lifted.agentId !== agent.id ? lifted : undefined;
                    const previewUntil = preview ? finishOf(agent, preview) : null;
                    const price =
                      preview && agent.rate !== undefined ? agent.rate * preview.estimate : null;
                    const kind = preview ? "preview" : until !== null ? "busy" : "free";
                    return h(
                      "li",
                      {
                        class: "ui-dbc__agent",
                        "data-agent": agent.id,
                        "data-target": isTarget ? "" : undefined,
                        key: agent.id,
                      },
                      [
                        h(
                          "span",
                          {
                            class: "ui-dbc__avatar",
                            "data-logo": agent.avatar ? "" : undefined,
                          },
                          agent.avatar ?? agent.name.slice(0, 1),
                        ),
                        h("span", { class: "ui-dbc__who" }, [
                          h("span", { class: "ui-dbc__name-line" }, [
                            h(
                              "span",
                              { class: "ui-dbc__name", dir: "auto", title: agent.name },
                              agent.name,
                            ),
                            h(
                              "span",
                              { class: "ui-dbc__key", "aria-hidden": "true" },
                              position + 1,
                            ),
                          ]),
                          h("span", { class: "ui-dbc__model" }, [
                            agent.model
                              ? h(
                                  "span",
                                  {
                                    class: "ui-dbc__model-text",
                                    dir: "auto",
                                    title: agent.model,
                                  },
                                  agent.model,
                                )
                              : null,
                            agent.rate === undefined
                              ? null
                              : h(
                                  "span",
                                  { class: "ui-dbc__rate" },
                                  `${props.renderCost(agent.rate)}/min`,
                                ),
                          ]),
                        ]),
                        h("span", { class: "ui-dbc__load" }, [
                          price !== null
                            ? h("span", { class: "ui-dbc__price" }, `+${props.renderCost(price)}`)
                            : null,
                          preview && previewUntil !== null
                            ? h(
                                "span",
                                { class: "ui-dbc__tag", "data-kind": kind },
                                `+${shortMinutes(preview.estimate)} until ${clockLabel(previewUntil, now)}`,
                              )
                            : h(
                                "span",
                                { class: "ui-dbc__tag", "data-kind": kind },
                                until !== null ? `Busy until ${clockLabel(until, now)}` : "Free",
                              ),
                        ]),
                        h("ul", { class: "ui-dbc__queue", "aria-label": `${agent.name}'s queue` }, [
                          ...shown.map((task, index) => chip(task, index === 0)),
                          rest.length > 0
                            ? h("li", { class: "ui-dbc__chip-slot ui-dbc__more" }, [
                                h(
                                  Button,
                                  {
                                    unstyled: true,
                                    type: "button",
                                    className: "ui-dbc__chip ui-dbc__chip--more",
                                    title: `${rest.length} more`,
                                  },
                                  () => `+${rest.length}`,
                                ),
                                h("span", { class: "ui-dbc__tip", role: "tooltip" }, [
                                  h(
                                    "ul",
                                    { class: "ui-dbc__tip-list" },
                                    rest.map((task) =>
                                      h("li", { key: task.id }, [
                                        h("span", { class: "ui-dbc__tip-title" }, task.title),
                                        h(
                                          "span",
                                          { class: "ui-dbc__tip-min" },
                                          `~${task.estimate} min`,
                                        ),
                                      ]),
                                    ),
                                  ),
                                ]),
                              ])
                            : null,
                        ]),
                      ],
                    );
                  }),
                ),
              ]),
            ]),
          ]),
          h(
            "span",
            { class: "ui-dbc__sr", id: howId },
            "Drag onto an agent, or press Enter, choose with the arrow keys and press Enter again. Number keys hand it over at once.",
          ),
          h("span", { class: "ui-dbc__sr", "aria-live": "polite" }, log.value),
          drag.value
            ? (() => {
                const ghostTask = byId(drag.value!.taskId);
                if (!ghostTask) return null;
                return h(
                  "div",
                  {
                    class: "ui-dbc__ghost",
                    style: {
                      left: `${drag.value!.left}px`,
                      top: `${drag.value!.top}px`,
                      width: `${drag.value!.width}px`,
                    },
                    "aria-hidden": "true",
                  },
                  TaskParts(ghostTask),
                );
              })()
            : null,
        ],
      );
    };
  },
});
