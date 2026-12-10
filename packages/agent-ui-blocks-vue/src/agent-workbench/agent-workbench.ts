import {
  computed,
  defineComponent,
  h,
  onBeforeUnmount,
  onMounted,
  shallowRef,
  useId,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-workbench/agent-workbench.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

export type WorkbenchNode = VNode | string | number | null | undefined;

export interface WorkbenchDetail {
  label: string;
  value: string;
}

export interface WorkbenchTool {
  id: string;
  name: string;
  logo?: WorkbenchNode;
  scope?: string;
  last?: string;
  when?: string;
  running?: boolean;
  details?: WorkbenchDetail[];
}

export interface WorkbenchFile {
  id: string;
  name: string;
  logo?: WorkbenchNode;
  meta?: string;
  details?: WorkbenchDetail[];
}

export interface WorkbenchStep {
  id: string;
  label: string;
  /** Where the step reaches: a tool id, "files" or "user" — the wire to it carries the light. */
  at?: string;
  icon?: WorkbenchNode;
  running?: boolean;
  state?: "done" | "running" | "failed";
}

export interface WorkbenchUser {
  name: string;
  message: string;
  photo?: string;
  avatar?: WorkbenchNode;
}

export interface WorkbenchAgent {
  id: string;
  name: string;
  subtitle?: string;
  details?: WorkbenchDetail[];
}

export interface AgentWorkbenchProps {
  user: WorkbenchUser;
  agent: WorkbenchAgent;
  tools?: WorkbenchTool[];
  files?: WorkbenchFile[];
  steps?: WorkbenchStep[];
  reading?: string;
  done?: boolean;
  title?: string;
  className?: string;
}

const NO_TOOLS: WorkbenchTool[] = [];
const NO_FILES: WorkbenchFile[] = [];
const NO_STEPS: WorkbenchStep[] = [];

const TOOL_SLOTS = 4;
const FILE_SLOTS = 4;
const CARD_TOOL_WIDTH = 236;
const DRAWER_LEAVE = 130;

// The capture page is a light-scheme document, so the transparent overlay buttons keep the
// user agent colors of that scheme even inside a dark host.
const HIT_STYLE = { colorScheme: "light" };

interface Wire {
  d: string;
  length: number;
  on: boolean;
}

interface Port {
  id: string;
  x: number;
  y: number;
  on: boolean;
}

interface Geometry {
  width: number;
  height: number;
  wires: Wire[];
  ports: Port[];
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

const EMPTY_GEOMETRY: Geometry = { width: 0, height: 0, wires: [], ports: [] };

const round = (value: number) => Math.round(value * 1000) / 1000;

const AgentMark = defineComponent({
  name: "WorkbenchAgentMark",
  props: {
    id: { type: String, default: undefined },
    busy: { type: Boolean, default: false },
    person: { type: Boolean, default: false },
  },
  setup(props) {
    return () => {
      let hash = 0;
      for (const character of props.id ?? "") hash = (hash * 31 + character.charCodeAt(0)) | 0;
      return h(
        "span",
        {
          class: "ui-awbc__mark",
          "aria-hidden": "true",
          "data-busy": props.busy ? "" : undefined,
          "data-person": props.person ? "" : undefined,
        },
        Array.from({ length: 9 }, (_, index) =>
          h("i", {
            key: index,
            "data-on": props.person || index === 4 || ((hash >>> index) & 1) === 1 ? "" : undefined,
            style: props.person
              ? undefined
              : { animationDelay: `${(Math.floor(index / 3) + (index % 3)) * 120}ms` },
          }),
        ),
      );
    };
  },
});

const Spinner = defineComponent({
  name: "WorkbenchSpinner",
  setup() {
    return () =>
      h(
        "svg",
        {
          class: "ui-awbc__spinner",
          width: "12",
          height: "12",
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
            "stroke-width": "2.5",
          }),
          h("path", {
            d: "M12 3.5A8.5 8.5 0 0 1 20.5 12",
            stroke: "currentColor",
            "stroke-linecap": "round",
            "stroke-width": "2.5",
          }),
        ],
      );
  },
});

const Check = defineComponent({
  name: "WorkbenchCheck",
  setup() {
    return () =>
      h(
        "svg",
        { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
        [
          h("path", {
            d: "M2.5 6.4 4.9 8.8 9.5 3.6",
            stroke: "currentColor",
            "stroke-width": "1.5",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
          }),
        ],
      );
  },
});

const Cross = defineComponent({
  name: "WorkbenchCross",
  setup() {
    return () =>
      h(
        "svg",
        { width: "12", height: "12", viewBox: "0 0 12 12", fill: "none", "aria-hidden": "true" },
        [
          h("path", {
            d: "M3 3l6 6M9 3 3 9",
            stroke: "currentColor",
            "stroke-width": "1.5",
            "stroke-linecap": "round",
          }),
        ],
      );
  },
});

const PageIcon = defineComponent({
  name: "WorkbenchPageIcon",
  setup() {
    return () =>
      h("svg", { viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" }, [
        h("path", {
          d: "M4 1.5h4.6L12 4.9v9.6H4z",
          stroke: "currentColor",
          "stroke-width": "1.2",
          "stroke-linejoin": "round",
        }),
        h("path", {
          d: "M8.4 1.7V5h3.3",
          stroke: "currentColor",
          "stroke-width": "1.2",
          "stroke-linejoin": "round",
        }),
      ]);
  },
});

const Folder = defineComponent({
  name: "WorkbenchFolder",
  props: { id: { type: String, required: true } },
  setup(props) {
    return () =>
      h("svg", { viewBox: "0 0 32 26", "aria-hidden": "true" }, [
        h("defs", null, [
          h(
            "linearGradient",
            { id: `ui-awbc-folder-${props.id}-b`, x1: "0", y1: "0", x2: "0", y2: "1" },
            [
              h("stop", { offset: "0", "stop-color": "#3E9FDF" }),
              h("stop", { offset: "1", "stop-color": "#2B88D2" }),
            ],
          ),
          h(
            "linearGradient",
            { id: `ui-awbc-folder-${props.id}-f`, x1: "0", y1: "0", x2: "0", y2: "1" },
            [
              h("stop", { offset: "0", "stop-color": "#74C9F9" }),
              h("stop", { offset: "1", "stop-color": "#5BB6EE" }),
            ],
          ),
        ]),
        h("path", {
          d: "M3.2 0h7.6c1.1 0 1.8.3 2.6 1l1.5 1.3c.6.5 1.2.7 2 .7h11.9A3.2 3.2 0 0 1 32 6.2v16.6a3.2 3.2 0 0 1-3.2 3.2H3.2A3.2 3.2 0 0 1 0 22.8V3.2A3.2 3.2 0 0 1 3.2 0Z",
          fill: `url(#ui-awbc-folder-${props.id}-b)`,
        }),
        h("rect", {
          y: "5",
          width: "32",
          height: "21",
          rx: "3.2",
          fill: `url(#ui-awbc-folder-${props.id}-f)`,
        }),
        h("rect", {
          x: "0.6",
          y: "5.3",
          width: "30.8",
          height: "0.8",
          rx: "0.4",
          fill: "#fff",
          opacity: "0.28",
        }),
        h("rect", { y: "21.2", width: "32", height: "0.7", fill: "#fff", opacity: "0.22" }),
        h("rect", { y: "22.8", width: "32", height: "0.7", fill: "#fff", opacity: "0.16" }),
      ]);
  },
});

function facts(rows: WorkbenchDetail[] | undefined): WorkbenchNode {
  if (!rows || rows.length === 0) return null;
  return h(
    "dl",
    { class: "ui-awbc__facts" },
    rows.map((row) =>
      h("div", { key: row.label }, [h("dt", null, row.label), h("dd", null, row.value)]),
    ),
  );
}

export const AgentWorkbench = defineComponent({
  name: "AgentWorkbench",
  inheritAttrs: false,
  props: {
    user: { type: Object as PropType<WorkbenchUser>, required: true },
    agent: { type: Object as PropType<WorkbenchAgent>, required: true },
    tools: { type: Array as PropType<WorkbenchTool[]>, default: () => NO_TOOLS },
    files: { type: Array as PropType<WorkbenchFile[]>, default: () => NO_FILES },
    steps: { type: Array as PropType<WorkbenchStep[]>, default: () => NO_STEPS },
    reading: { type: String, default: undefined },
    done: { type: Boolean, default: false },
    title: { type: String, default: undefined },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs }) {
    const openId = shallowRef<string | null>(null);
    const leavingId = shallowRef<string | null>(null);
    const placement = shallowRef<{ side: "below" | "above"; align?: "end" }>({ side: "below" });
    const photoFailed = shallowRef(false);
    const geometry = shallowRef<Geometry>(EMPTY_GEOMETRY);

    const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
    const workId = useId();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const triggers = new Map<string, HTMLButtonElement | null>();
    const stageRef = shallowRef<HTMLElement | null>(null);
    const userRef = shallowRef<HTMLElement | null>(null);
    const agentRef = shallowRef<HTMLElement | null>(null);
    const filesRef = shallowRef<HTMLElement | null>(null);
    const toolRefs: Array<HTMLElement | null> = [];
    let signature = "";
    let observer: ResizeObserver | undefined;

    onBeforeUnmount(() => {
      if (timer) clearTimeout(timer);
      observer?.disconnect();
    });

    const shownTools = computed(() =>
      props.tools.length > TOOL_SLOTS ? props.tools.slice(0, TOOL_SLOTS - 1) : props.tools,
    );
    const restTools = computed(() => props.tools.slice(shownTools.value.length));
    const shownFiles = computed(() => props.files.slice(0, FILE_SLOTS));
    const restFiles = computed(() => props.files.slice(shownFiles.value.length));
    const recent = computed(() => props.steps.slice(-3).toReversed());
    const runningStep = computed(() => props.steps.find((step) => step.running));
    const activeAt = computed(() => (props.done ? null : (runningStep.value?.at ?? null)));

    const close = (id: string | null) => {
      if (!id) return;
      openId.value = null;
      leavingId.value = id;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        leavingId.value = null;
      }, DRAWER_LEAVE);
    };

    const toggle = (id: string, element: HTMLElement | null) => {
      if (openId.value === id) {
        close(id);
        return;
      }
      if (element) {
        const rect = element.getBoundingClientRect();
        placement.value = {
          side: rect.bottom + 240 > window.innerHeight ? "above" : "below",
          align: rect.left > window.innerWidth * 0.55 ? "end" : undefined,
        };
      } else {
        placement.value = { side: "below" };
      }
      leavingId.value = null;
      openId.value = id;
    };

    watch(
      openId,
      (id, _previous, onCleanup) => {
        if (!id) return;
        const onDown = (event: PointerEvent) => {
          const target = event.target;
          if (!(target instanceof Node)) return;
          const trigger = triggers.get(id);
          if (trigger?.contains(target)) return;
          if (document.querySelector(".ui-awbc__pop")?.contains(target)) return;
          close(id);
        };
        const onKey = (event: KeyboardEvent) => {
          if (event.key !== "Escape") return;
          close(id);
          triggers.get(id)?.focus();
        };
        document.addEventListener("pointerdown", onDown);
        document.addEventListener("keydown", onKey);
        onCleanup(() => {
          document.removeEventListener("pointerdown", onDown);
          document.removeEventListener("keydown", onKey);
        });
      },
      { flush: "post" },
    );

    const measure = () => {
      const stage = stageRef.value;
      if (!stage) return;
      const base = stage.getBoundingClientRect();
      if (base.width < 1 || base.height < 1) return;
      const box = (element: HTMLElement | null): Box | null => {
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        if (rect.width < 1) return null;
        return {
          left: rect.left - base.left,
          top: rect.top - base.top,
          right: rect.right - base.left,
          bottom: rect.bottom - base.top,
          width: rect.width,
          height: rect.height,
          cx: rect.left - base.left + rect.width / 2,
          cy: rect.top - base.top + rect.height / 2,
        };
      };

      const wires: Wire[] = [];
      const ports: Port[] = [];
      const horizontal = (from: Box, to: Box, on: boolean, id: string) => {
        const y = round((from.cy + to.cy) / 2);
        const x1 = round(from.right);
        const x2 = round(to.left);
        wires.push({ d: `M${x1} ${y}H${x2}`, length: Math.abs(x2 - x1), on });
        ports.push({ id: `${id}-from`, x: x1, y, on }, { id: `${id}-to`, x: x2, y, on });
      };

      const userBox = box(userRef.value);
      const agentBox = box(agentRef.value);
      const filesBox = box(filesRef.value);

      if (userBox && agentBox)
        horizontal(userBox, agentBox, activeAt.value === "user", "user-agent");
      if (agentBox && filesBox)
        horizontal(agentBox, filesBox, activeAt.value === "files", "agent-files");

      if (agentBox) {
        shownTools.value.forEach((tool, index) => {
          const target = box(toolRefs[index] ?? null);
          if (!target) return;
          const on = tool.id === activeAt.value;
          const inset = agentBox.width * 0.25;
          const source = round(
            Math.min(
              Math.max(target.cx, agentBox.left + inset),
              agentBox.left + agentBox.width - inset,
            ),
          );
          const bottom = round(agentBox.bottom);
          const top = round(target.top);
          const middle = round((agentBox.bottom + target.top) / 2);
          const dx = target.cx - source;
          const radius = Math.min(10, Math.abs(dx) / 2, (target.top - agentBox.bottom) / 4);
          let d: string;
          let length: number;
          if (Math.abs(dx) < 1 || target.top <= agentBox.bottom) {
            d = `M${source} ${bottom}V${top}`;
            length = top - bottom;
          } else {
            const direction = dx > 0 ? 1 : -1;
            const targetX = round(target.cx);
            d =
              `M${source} ${bottom}V${round(middle - radius)}` +
              `Q${source} ${middle} ${round(source + direction * radius)} ${middle}` +
              `H${round(targetX - direction * radius)}` +
              `Q${targetX} ${middle} ${targetX} ${round(middle + radius)}` +
              `V${top}`;
            length = top - bottom + Math.abs(dx);
          }
          wires.push({ d, length, on });
          ports.push(
            { id: `tool-${tool.id}-from`, x: source, y: bottom, on },
            { id: `tool-${tool.id}-to`, x: round(target.cx), y: top, on },
          );
        });
      }

      const next: Geometry = {
        width: round(base.width),
        height: round(base.height),
        wires,
        ports,
      };
      const key = JSON.stringify(next);
      if (key === signature) return;
      signature = key;
      geometry.value = next;

      observer?.disconnect();
      if (typeof ResizeObserver !== "undefined") {
        observer = new ResizeObserver(measure);
        for (const element of [stage, userRef.value, agentRef.value, filesRef.value]) {
          if (element) observer.observe(element);
        }
        for (const element of toolRefs) if (element) observer.observe(element);
      }
    };

    onMounted(measure);
    watch([activeAt, shownTools, shownFiles, recent], measure, { flush: "post" });

    const activeWire = computed(() => geometry.value.wires.find((wire) => wire.on));
    const stateLabel = computed(() => (props.done ? "Done" : "Working"));
    const drawerOpen = computed(() => openId.value ?? leavingId.value);
    const leaving = computed(() => leavingId.value !== null && openId.value === null);
    const stepText = (step: WorkbenchStep) => step.label || (props.done ? "Done" : "Working…");

    const registerTrigger = (key: string) => (element: unknown) => {
      const instance = element as { $el?: HTMLElement } | null;
      const node =
        instance && typeof instance === "object" && "$el" in instance
          ? (instance.$el ?? null)
          : (instance as HTMLElement | null);
      triggers.set(key, node as HTMLButtonElement | null);
    };

    const isLiveStep = (step: WorkbenchStep) =>
      !props.done && (step.running === true || step.state === "running");

    const toolCard = (tool: WorkbenchTool, index: number): VNode => {
      const key = `tool:${tool.id}`;
      const stepHere = props.steps.find((step) => step.at === tool.id);
      const live = !props.done && (tool.running === true || runningStep.value?.at === tool.id);
      const used = !live && stepHere !== undefined;
      const open = drawerOpen.value === key;
      const logo = tool.logo ?? h(PageIcon);
      return h("li", { key: tool.id }, [
        h(
          "div",
          {
            class: "ui-awbc__card ui-awbc__tool",
            "data-open": openId.value === key ? "" : undefined,
            ref: (element: unknown) => {
              const instance = element as { $el?: HTMLElement } | null;
              toolRefs[index] =
                instance && typeof instance === "object" && "$el" in instance
                  ? (instance.$el ?? null)
                  : (element as HTMLElement | null);
            },
          },
          [
            h(
              Button,
              {
                unstyled: true,
                type: "button",
                className: "ui-awbc__hit",
                style: HIT_STYLE,
                "data-awbc-trigger": "",
                "aria-label": `${tool.name} – details`,
                "aria-expanded": openId.value === key,
                ref: registerTrigger(key),
                onClick: (event: MouseEvent) => toggle(key, event.currentTarget as HTMLElement),
              },
              () => [],
            ),
            h("div", { class: "ui-awbc__tool-head" }, [
              h("span", { class: "ui-awbc__tool-logo", "aria-hidden": "true" }, [logo]),
              h("span", { class: "ui-awbc__tool-who" }, [
                h("b", { dir: "auto" }, tool.name),
                tool.scope ? h("span", { dir: "auto", title: tool.scope }, tool.scope) : null,
              ]),
              h(
                "span",
                {
                  class: "ui-awbc__tag",
                  "data-state": live ? "on" : used ? "used" : undefined,
                },
                [live ? "Calling" : used ? "Used" : "Ready"],
              ),
            ]),
            h("p", { class: "ui-awbc__tool-last", dir: "auto" }, [
              h("span", { class: "ui-awbc__tool-what" }, [
                live
                  ? h("span", { class: "ui-awbc__shine" }, stepHere?.label || "Working…")
                  : (tool.last ?? "Nothing yet"),
              ]),
              tool.when ? h("span", { class: "ui-awbc__tool-when" }, tool.when) : null,
            ]),
            open
              ? h(
                  "div",
                  {
                    class: "ui-awbc__pop",
                    "data-side": placement.value.side,
                    "data-align": placement.value.align,
                    "data-leaving": leaving.value ? "" : undefined,
                    role: "region",
                    "aria-label": `${tool.name} details`,
                  },
                  [
                    h("div", { class: "ui-awbc__pop-head" }, [
                      h("span", { class: "ui-awbc__tool-logo", "aria-hidden": "true" }, [logo]),
                      h("span", { class: "ui-awbc__pop-who" }, [
                        h("b", { dir: "auto" }, tool.name),
                        tool.scope ? h("span", null, tool.scope) : null,
                      ]),
                      h(
                        "span",
                        {
                          class: "ui-awbc__tag",
                          "data-state": live ? "on" : used ? "used" : undefined,
                        },
                        [live ? "Calling" : used ? "Used" : "Ready"],
                      ),
                    ]),
                    facts(tool.details),
                    h("div", { class: "ui-awbc__pop-run" }, [
                      h("span", { class: "ui-awbc__pop-label" }, "For this request"),
                      props.steps.filter((step) => step.at === tool.id).length
                        ? h(
                            "ol",
                            { class: "ui-awbc__pop-steps" },
                            props.steps
                              .filter((step) => step.at === tool.id)
                              .map((step) =>
                                h(
                                  "li",
                                  { key: step.id, "data-live": isLiveStep(step) ? "" : undefined },
                                  [h("span", { class: "ui-awbc__step-text" }, stepText(step))],
                                ),
                              ),
                          )
                        : h("span", { class: "ui-awbc__pop-none" }, "Nothing yet"),
                    ]),
                  ],
                )
              : null,
          ],
        ),
      ]);
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-awbc", props.className, attrClass as string | undefined);
      return h(
        "section",
        { ...rest, class: classValue, "aria-label": props.title ?? "Agent workbench" },
        [
          h("div", { class: "ui-awbc__stage", ref: stageRef }, [
            h(
              "svg",
              {
                class: "ui-awbc__wires",
                width: geometry.value.width,
                height: geometry.value.height,
                viewBox: `0 0 ${geometry.value.width} ${geometry.value.height}`,
                "aria-hidden": "true",
              },
              [
                geometry.value.wires.map((wire) =>
                  h("path", {
                    key: wire.d,
                    class: "ui-awbc__wire",
                    "data-on": wire.on ? "" : undefined,
                    d: wire.d,
                  }),
                ),
                activeWire.value
                  ? h(
                      "g",
                      { class: "ui-awbc__light" },
                      Array.from({ length: 8 }, (_, index) =>
                        h("path", {
                          key: index,
                          d: activeWire.value!.d,
                          style: {
                            strokeDasharray: `${round(
                              (index + 1) * activeWire.value!.length * 0.0875,
                            )}, ${round(activeWire.value!.length * 2.4)}`,
                          },
                        }),
                      ),
                    )
                  : null,
              ],
            ),
            h(
              "svg",
              {
                class: "ui-awbc__wires ui-awbc__ports",
                width: geometry.value.width,
                height: geometry.value.height,
                viewBox: `0 0 ${geometry.value.width} ${geometry.value.height}`,
                "aria-hidden": "true",
              },
              geometry.value.ports.map((port) =>
                h("circle", {
                  key: port.id,
                  cx: port.x,
                  cy: port.y,
                  r: "3.25",
                  class: "ui-awbc__port",
                  "data-on": port.on ? "" : undefined,
                }),
              ),
            ),
            h(
              "div",
              {
                class: "ui-awbc__card ui-awbc__user",
                "data-on": props.steps.length ? "" : undefined,
                ref: userRef,
              },
              [
                h("div", { class: "ui-awbc__who" }, [
                  h(
                    "span",
                    {
                      class: "ui-awbc__avatar",
                      "data-photo": props.user.photo ? "" : undefined,
                    },
                    [
                      props.user.avatar ??
                        (props.user.photo && !photoFailed.value
                          ? h("img", {
                              alt: "",
                              src: props.user.photo,
                              onError: () => {
                                photoFailed.value = true;
                              },
                            })
                          : h(AgentMark, { person: true })),
                    ],
                  ),
                  h("span", { class: "ui-awbc__name", dir: "auto" }, props.user.name),
                ]),
                h("p", { class: "ui-awbc__message", dir: "auto" }, [
                  h("span", null, props.user.message),
                ]),
              ],
            ),
            h(
              "div",
              {
                class: "ui-awbc__card ui-awbc__agent",
                "data-open": openId.value === "agent" ? "" : undefined,
                ref: agentRef,
              },
              [
                h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-awbc__hit",
                    style: HIT_STYLE,
                    "data-awbc-trigger": "",
                    "aria-label": `${props.agent.name} – details`,
                    "aria-expanded": openId.value === "agent",
                    ref: registerTrigger("agent"),
                    onClick: (event: MouseEvent) =>
                      toggle("agent", event.currentTarget as HTMLElement),
                  },
                  () => [],
                ),
                h("div", { class: "ui-awbc__agent-head" }, [
                  h("span", { class: "ui-awbc__avatar" }, [
                    h(AgentMark, { id: props.agent.id, busy: !props.done }),
                  ]),
                  h("span", { class: "ui-awbc__agent-who" }, [
                    h("b", { dir: "auto" }, props.agent.name),
                    props.agent.subtitle ? h("span", { dir: "auto" }, props.agent.subtitle) : null,
                  ]),
                  h("span", { class: "ui-awbc__state", "data-done": props.done ? "" : undefined }, [
                    props.done ? h(Check) : h(Spinner),
                    stateLabel.value,
                  ]),
                ]),
                h(
                  "ol",
                  {
                    class: "ui-awbc__work",
                    "aria-label": "What it does",
                    "aria-live": "polite",
                    id: workId,
                  },
                  Array.from({ length: 3 }, (_, index) => {
                    const step = recent.value[index];
                    if (!step) {
                      return index === 0 && recent.value.length === 0
                        ? h("li", { key: "waiting", class: "ui-awbc__step ui-awbc__waiting" }, [
                            h("span", { class: "ui-awbc__step-text", dir: "auto" }, [
                              "Waiting for a request",
                            ]),
                          ])
                        : h("li", {
                            key: `empty-${index}`,
                            class: "ui-awbc__step",
                            "data-empty": "",
                            "aria-hidden": "true",
                          });
                    }
                    const live = !props.done && (step.running === true || step.state === "running");
                    return h(
                      "li",
                      {
                        key: step.id,
                        class: "ui-awbc__step",
                        "data-live": live ? "" : undefined,
                      },
                      [
                        step.icon
                          ? h("span", { class: "ui-awbc__step-logo", "aria-hidden": "true" }, [
                              step.icon,
                            ])
                          : h("span", { class: "ui-awbc__step-icon", "aria-hidden": "true" }, [
                              live
                                ? h("i", { class: "ui-awbc__spin" })
                                : step.state === "failed"
                                  ? h(Cross)
                                  : h(Check),
                            ]),
                        h("span", { class: "ui-awbc__step-text", dir: "auto" }, [
                          live
                            ? h("span", { class: "ui-awbc__shine" }, stepText(step))
                            : stepText(step),
                        ]),
                      ],
                    );
                  }),
                ),
                drawerOpen.value === "agent"
                  ? h(
                      "div",
                      {
                        class: "ui-awbc__pop",
                        "data-side": "below",
                        "data-leaving": leaving.value ? "" : undefined,
                        role: "region",
                        "aria-label": `${props.agent.name} details`,
                      },
                      [
                        h("div", { class: "ui-awbc__pop-head" }, [
                          h("span", { class: "ui-awbc__avatar" }, [
                            h(AgentMark, { id: props.agent.id, person: props.done }),
                          ]),
                          h("span", { class: "ui-awbc__pop-who" }, [
                            h("b", null, props.agent.name),
                            props.agent.subtitle ? h("span", null, props.agent.subtitle) : null,
                          ]),
                          h(
                            "span",
                            { class: "ui-awbc__tag", "data-state": props.done ? "used" : "on" },
                            [stateLabel.value],
                          ),
                        ]),
                        facts(props.agent.details),
                        h("div", { class: "ui-awbc__pop-run" }, [
                          h("span", { class: "ui-awbc__pop-label" }, "What it does now"),
                          recent.value.length
                            ? h(
                                "ol",
                                { class: "ui-awbc__pop-steps" },
                                recent.value.map((step) =>
                                  h(
                                    "li",
                                    {
                                      key: step.id,
                                      "data-live": isLiveStep(step) ? "" : undefined,
                                    },
                                    [h("span", { class: "ui-awbc__step-text" }, stepText(step))],
                                  ),
                                ),
                              )
                            : h("span", { class: "ui-awbc__pop-none" }, "Waiting for a request"),
                        ]),
                      ],
                    )
                  : null,
              ],
            ),
            h("div", { class: "ui-awbc__card ui-awbc__files", ref: filesRef }, [
              h("div", { class: "ui-awbc__files-head" }, [
                h("span", { class: "ui-awbc__folder" }, [h(Folder, { id: uid })]),
                h("span", { class: "ui-awbc__files-title" }, [
                  h("b", null, "Uploaded files"),
                  h(
                    "span",
                    null,
                    `${props.files.length} file${props.files.length === 1 ? "" : "s"}`,
                  ),
                ]),
              ]),
              h("ul", { class: "ui-awbc__file-list" }, [
                ...shownFiles.value.map((file) => {
                  const key = `file:${file.id}`;
                  const open = drawerOpen.value === key;
                  const logo = file.logo ?? h(PageIcon);
                  const logoClass = cn(
                    "ui-awbc__file-logo",
                    file.logo ? undefined : "ui-awbc__file-icon",
                  );
                  return h("li", { class: "ui-awbc__file-item", key: file.id }, [
                    h(
                      Button,
                      {
                        unstyled: true,
                        type: "button",
                        className: "ui-awbc__file",
                        "data-awbc-trigger": "",
                        "data-on": props.reading === file.id ? "" : undefined,
                        "aria-label": `${file.name} – details`,
                        "aria-expanded": openId.value === key,
                        ref: registerTrigger(key),
                        onClick: (event: MouseEvent) =>
                          toggle(key, event.currentTarget as HTMLElement),
                      },
                      () => [
                        h("span", { class: logoClass, "aria-hidden": "true" }, [logo]),
                        h("span", { class: "ui-awbc__file-name", dir: "auto", title: file.name }, [
                          file.name,
                        ]),
                        file.meta ? h("span", { class: "ui-awbc__file-meta" }, file.meta) : null,
                      ],
                    ),
                    open
                      ? h(
                          "div",
                          {
                            class: "ui-awbc__pop",
                            "data-side": "below",
                            "data-leaving": leaving.value ? "" : undefined,
                            role: "region",
                            "aria-label": `${file.name} details`,
                          },
                          [
                            h("div", { class: "ui-awbc__pop-head" }, [
                              h("span", { class: logoClass, "aria-hidden": "true" }, [logo]),
                              h("span", { class: "ui-awbc__pop-who" }, [
                                h("b", { dir: "auto" }, file.name),
                                file.meta ? h("span", null, file.meta) : null,
                              ]),
                            ]),
                            facts(file.details),
                          ],
                        )
                      : null,
                  ]);
                }),
                restFiles.value.length
                  ? h("li", { class: "ui-awbc__file-item" }, [
                      h("span", { class: "ui-awbc__file-more" }, [
                        `+${restFiles.value.length} more`,
                      ]),
                    ])
                  : null,
              ]),
            ]),
            h(
              "ul",
              {
                class: "ui-awbc__tools",
                style: {
                  gridTemplateColumns:
                    shownTools.value.length > 2
                      ? `repeat(${shownTools.value.length}, minmax(0px, 1fr))`
                      : `repeat(${Math.max(shownTools.value.length, 1)}, ${CARD_TOOL_WIDTH}px)`,
                },
              },
              [
                ...shownTools.value.map(toolCard),
                restTools.value.length
                  ? h("li", null, [
                      h("div", { class: "ui-awbc__card ui-awbc__tool ui-awbc__more" }, [
                        h("div", { class: "ui-awbc__tool-head" }, [
                          h("span", { class: "ui-awbc__more-logos", "aria-hidden": "true" }, [
                            restTools.value.map((tool) =>
                              h("span", { class: "ui-awbc__tool-logo", key: tool.id }, [
                                tool.logo ?? h(PageIcon),
                              ]),
                            ),
                          ]),
                          h("span", { class: "ui-awbc__tool-who" }, [
                            h("b", null, `+${restTools.value.length} more tools`),
                          ]),
                        ]),
                        h("p", { class: "ui-awbc__tool-last" }, [
                          h("span", { class: "ui-awbc__tool-what" }, [
                            restTools.value
                              .map((tool) => tool.name)
                              .join(", ")
                              .slice(0, 40),
                          ]),
                        ]),
                      ]),
                    ])
                  : null,
              ],
            ),
          ]),
        ],
      );
    };
  },
});
