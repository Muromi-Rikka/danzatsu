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
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/decision-tree/decision-tree.css";
import { Button } from "@danzatsu/agent-ui-vue/button";
import { Textarea } from "@danzatsu/agent-ui-vue/textarea";

export type DecisionNode = VNode | string | number | null | undefined;

export interface DecisionNote {
  text: string;
  note?: string;
  source?: string;
}

export type DecisionText = string | DecisionNote | (string | DecisionNote)[];

export interface DecisionAsk {
  question: string;
  options: DecisionOption[];
}

export interface DecisionOption {
  label: string;
  effects?: DecisionText[];
  pick?: boolean;
  icon?: DecisionNode;
  apps?: DecisionNode[];
  next?: DecisionAsk;
}

export type DecisionRisk = "high" | "medium" | "low";

export interface Decision {
  id: string;
  question: string;
  context?: string;
  agent: string;
  model?: string;
  icon?: DecisionNode;
  risk?: DecisionRisk;
  options: DecisionOption[];
}

export type DecisionChoice =
  | {
      index: number;
      option: DecisionOption;
      followUp?: { index: number; option: DecisionOption };
    }
  | { other: string };

export interface DecisionTreeHandle {
  hover: (index: number | null) => void;
  choose: (index: number) => void;
  setOther: (text: string) => void;
  send: () => void;
  next: () => void;
  previous: () => void;
  peek: (index: number | null) => void;
}

export interface DecisionTreeProps {
  decisions: Decision[];
  onChoose?: (decision: Decision, choice: DecisionChoice) => string | void | Promise<string | void>;
  allowOther?: boolean;
  title?: string;
  className?: string;
}

const RISK_LABEL: Record<DecisionRisk, string> = {
  high: "High risk",
  medium: "Medium risk",
  low: "Low risk",
};

const GROUP_LABEL = "How should the agent go on?";
const NUMBER = new Intl.NumberFormat("en-US");
const RESOLVE_PICK_MS = 1500;
const RESOLVE_OTHER_MS = 2600;
const ANSWER_MS = 700;
const LEAVE_MS = 280;
const PRESS_MS = 220;
const NARROW_AT = 640;

interface Picked {
  id: string;
  i: number;
  j?: number;
  other?: string;
  answer?: string;
  leaving?: boolean;
}

interface PathGeo {
  id: string;
  kind: "branch" | "leaf" | "sub" | "out";
  b: number;
  s?: number;
  d: string;
}

interface Box {
  l: number;
  t: number;
  r: number;
  b: number;
  h: number;
}

function initial(agent: string): string {
  return (agent.match(/[\p{L}\p{N}]/u)?.[0] ?? "").toUpperCase() || "AI";
}

function agentName(agent: string): string {
  return agent.trim() || "Agent";
}

function prefersReduced(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** All flagged notes of a decision, in render order. */
function decisionNotes(decision: Decision): DecisionNote[] {
  const tokens: DecisionNote[] = [];
  for (const option of decision.options) {
    const effects = option.next
      ? option.next.options.flatMap((sub) => sub.effects ?? [])
      : (option.effects ?? []);
    for (const effect of effects) {
      if (typeof effect === "string") continue;
      if (Array.isArray(effect)) {
        for (const part of effect) if (typeof part !== "string") tokens.push(part);
      } else {
        tokens.push(effect);
      }
    }
  }
  return tokens;
}

function wideWire(x1: number, y1: number, x2: number, y2: number): string {
  const diff = y2 - y1;
  if (Math.abs(diff) < 2) return `M${x1} ${y1}H${x2}`;
  const mid = Math.round(x1 + (x2 - x1) / 2);
  const radius = Math.min(8, Math.abs(diff) / 2, (x2 - x1) / 2);
  const down = Math.sign(diff);
  return (
    `M${x1} ${y1}H${mid - radius}` +
    `Q${mid} ${y1} ${mid} ${y1 + down * radius}` +
    `V${y2 - down * radius}` +
    `Q${mid} ${y2} ${mid + radius} ${y2}H${x2}`
  );
}

function narrowWire(x1: number, y1: number, x2: number, y2: number): string {
  if (x2 - x1 < 2) return `M${x1} ${y1}V${y2}`;
  const radius = Math.min(8, (y2 - y1) / 2, (x2 - x1) / 2);
  return `M${x1} ${y1}V${y2 - radius}Q${x1} ${y2} ${x1 + radius} ${y2}H${x2}`;
}

const Check = defineComponent({
  name: "DecisionCheck",
  props: { size: { type: Number, default: 16 } },
  setup(props) {
    return () =>
      h(
        "svg",
        {
          width: props.size,
          height: props.size,
          viewBox: "0 0 24 24",
          fill: "none",
          "aria-hidden": "true",
        },
        [
          h("path", {
            d: "M5 14L8.5 17.5L19 6.5",
            stroke: "currentColor",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-width": "1.8",
          }),
        ],
      );
  },
});

const EmptyMark = defineComponent({
  name: "DecisionEmptyMark",
  setup() {
    return () =>
      h(
        "svg",
        {
          width: "22",
          height: "22",
          viewBox: "0 0 24 24",
          fill: "none",
          "aria-hidden": "true",
        },
        [
          h("path", {
            d: "M18.9905 19H19M18.9905 19C18.3678 19.6175 17.2393 19.4637 16.4479 19.4637C15.4765 19.4637 15.0087 19.6537 14.3154 20.347C13.7251 20.9374 12.9337 22 12 22C11.0663 22 10.2749 20.9374 9.68457 20.347C8.99128 19.6537 8.52349 19.4637 7.55206 19.4637C6.76068 19.4637 5.63218 19.6175 5.00949 19C4.38181 18.3776 4.53628 17.2444 4.53628 16.4479C4.53628 15.4414 4.31616 14.9786 3.59938 14.2618C2.53314 13.1956 2.00002 12.6624 2 12C2.00001 11.3375 2.53312 10.8044 3.59935 9.73817C4.2392 9.09832 4.53628 8.46428 4.53628 7.55206C4.53628 6.76065 4.38249 5.63214 5 5.00944C5.62243 4.38178 6.7556 4.53626 7.55208 4.53626C8.46427 4.53626 9.09832 4.2392 9.73815 3.59937C10.8044 2.53312 11.3375 2 12 2C12.6625 2 13.1956 2.53312 14.2618 3.59937C14.9015 4.23907 15.5355 4.53626 16.4479 4.53626C17.2393 4.53626 18.3679 4.38247 18.9906 5C19.6182 5.62243 19.4637 6.75559 19.4637 7.55206C19.4637 8.55858 19.6839 9.02137 20.4006 9.73817C21.4669 10.8044 22 11.3375 22 12C22 12.6624 21.4669 13.1956 20.4006 14.2618C19.6838 14.9786 19.4637 15.4414 19.4637 16.4479C19.4637 17.2444 19.6182 18.3776 18.9905 19Z",
            stroke: "currentColor",
            "stroke-width": "1.6",
          }),
          h("path", {
            d: "M9 12.8929C9 12.8929 10.2 13.5447 10.8 14.5C10.8 14.5 12.6 10.75 15 9.5",
            stroke: "currentColor",
            "stroke-linecap": "round",
            "stroke-linejoin": "round",
            "stroke-width": "1.6",
          }),
        ],
      );
  },
});

const Label = defineComponent({
  name: "DecisionLabel",
  props: { option: { type: Object as PropType<DecisionOption>, required: true } },
  setup(props) {
    return () =>
      h("span", { class: "ui-dctc__label" }, [
        props.option.icon
          ? h("span", { class: "ui-dctc__icon", "aria-hidden": "true" }, [props.option.icon])
          : null,
        h("span", { class: "ui-dctc__label-text", dir: "auto" }, props.option.label),
      ]);
  },
});

const AppIcons = defineComponent({
  name: "DecisionAppIcons",
  props: { apps: { type: Array as PropType<DecisionNode[]>, default: undefined } },
  setup(props) {
    return () => {
      if (!props.apps?.length) return null;
      return h(
        "span",
        { class: "ui-dctc__apps", "aria-hidden": "true" },
        props.apps.map((app, at) => h("span", { class: "ui-dctc__app", key: at }, [app])),
      );
    };
  },
});

export const DecisionTree = defineComponent({
  name: "DecisionTree",
  inheritAttrs: false,
  props: {
    decisions: { type: Array as PropType<Decision[]>, required: true },
    onChoose: {
      type: Function as PropType<
        (decision: Decision, choice: DecisionChoice) => string | void | Promise<string | void>
      >,
      default: undefined,
    },
    allowOther: { type: Boolean, default: true },
    title: { type: String, default: "Decisions" },
    className: { type: String, default: undefined },
  },
  setup(props, { attrs, expose }) {
    const tipId = `${useId()}-tip`;
    const rootRef = shallowRef<HTMLElement | null>(null);
    const bodyRef = shallowRef<HTMLElement | null>(null);
    const treeRef = shallowRef<HTMLElement | null>(null);
    const tipRef = shallowRef<HTMLElement | null>(null);
    const inputRef = shallowRef<{ $el?: HTMLTextAreaElement } | null>(null);
    const growRef = shallowRef<HTMLElement | null>(null);
    const mirrorRef = shallowRef<HTMLElement | null>(null);
    const nodeRefs = new Map<string, HTMLElement>();
    const flagRefs = new Map<number, HTMLElement>();
    let timers: number[] = [];
    let treeObserver: ResizeObserver | undefined;

    const later = (run: () => void, ms: number) => {
      timers.push(window.setTimeout(run, ms));
    };

    onBeforeUnmount(() => {
      for (const id of timers) window.clearTimeout(id);
      timers = [];
      treeObserver?.disconnect();
    });

    const done = shallowRef<Record<string, boolean>>({});
    const cursor = shallowRef(0);
    const picked = shallowRef<Picked | null>(null);
    const hot = shallowRef<number | null>(null);
    const tipHover = shallowRef<number | null>(null);
    const tipKey = shallowRef<number | null>(null);
    const pressed = shallowRef<string | null>(null);
    const otherOpen = shallowRef(false);
    const other = shallowRef("");
    const live = shallowRef("");
    const narrow = shallowRef(false);
    const paths = shallowRef<PathGeo[]>([]);
    const size = shallowRef({ w: 0, h: 0 });

    const keyed = computed(() => {
      const map = new Map<Decision, string>();
      const seen = new Map<string, number>();
      for (const decision of props.decisions) {
        const repeat = seen.get(decision.id) ?? 0;
        seen.set(decision.id, repeat + 1);
        map.set(decision, repeat ? `${decision.id}#${repeat}` : decision.id);
      }
      return map;
    });
    const keyOf = (decision: Decision) => keyed.value.get(decision) ?? decision.id;

    const pending = computed(() =>
      props.decisions.filter((decision) => !done.value[keyOf(decision)]),
    );
    const shown = computed(() => Math.min(cursor.value, pending.value.length - 1));
    const current = computed(() => (shown.value >= 0 ? pending.value[shown.value] : undefined));
    const currentKey = computed(() => (current.value ? keyOf(current.value) : ""));
    const activePicked = computed(() =>
      picked.value && picked.value.id === currentKey.value ? picked.value : null,
    );
    const awaiting = computed(() =>
      activePicked.value &&
      activePicked.value.other === undefined &&
      activePicked.value.j === undefined
        ? current.value?.options[activePicked.value.i]?.next
        : undefined,
    );
    const decided = computed(() => Object.keys(done.value).length);

    const notes = computed(() => (current.value ? decisionNotes(current.value) : []));
    const tipIndex = computed(() => tipHover.value ?? tipKey.value);
    const noteVisible = computed(
      () => tipIndex.value !== null && (!activePicked.value || Boolean(awaiting.value)),
    );
    const note = computed(() =>
      tipIndex.value === null || !noteVisible.value ? undefined : notes.value[tipIndex.value],
    );

    const register = (key: string) => (element: unknown) => {
      const instance = element as { $el?: HTMLElement } | null;
      const node =
        instance && typeof instance === "object" && "$el" in instance
          ? (instance.$el ?? null)
          : (instance as HTMLElement | null);
      if (node) nodeRefs.set(key, node);
      else nodeRefs.delete(key);
    };

    const announcer = (message: string) => {
      live.value = message;
    };

    const focusRoot = () => {
      requestAnimationFrame(() => rootRef.value?.focus({ preventScroll: true }));
    };

    const press = (key: string) => {
      pressed.value = key;
      later(() => {
        if (pressed.value === key) pressed.value = null;
      }, PRESS_MS);
    };

    const settle = (decision: Decision, ms: number) => {
      const key = keyOf(decision);
      const leave = prefersReduced() ? 0 : LEAVE_MS;
      later(() => {
        const at = picked.value;
        if (at && at.id === key) picked.value = { ...at, leaving: true };
      }, ms);
      later(() => {
        if (!done.value[key]) done.value = { ...done.value, [key]: true };
        const at = picked.value;
        if (at && at.id === key) picked.value = null;
        hot.value = null;
        tipHover.value = null;
        tipKey.value = null;
        pressed.value = null;
        otherOpen.value = false;
        other.value = "";
        if (rootRef.value?.contains(document.activeElement)) focusRoot();
      }, ms + leave);
    };

    const choose = (at: number) => {
      const decision = current.value;
      if (!decision) return;
      const key = keyOf(decision);
      const active = activePicked.value;
      const ask = awaiting.value;
      if (ask && active) {
        const option = ask.options[at];
        if (!option) return;
        const parent = decision.options[active.i];
        if (!parent) return;
        press(`sopt:${active.i}:${at}`);
        hot.value = null;
        tipKey.value = null;
        picked.value = { ...active, j: at };
        announcer(`${option.label} – picked. ${agentName(decision.agent)} goes ahead.`);
        void props.onChoose?.(decision, {
          index: active.i,
          option: parent,
          followUp: { index: at, option },
        });
        settle(decision, RESOLVE_PICK_MS);
        return;
      }
      if (active) return;
      if (props.allowOther && at === decision.options.length) {
        press("other");
        otherOpen.value = true;
        hot.value = at;
        return;
      }
      const option = decision.options[at];
      if (!option) return;
      press(`opt:${at}`);
      hot.value = null;
      tipKey.value = null;
      picked.value = { id: key, i: at };
      if (option.next) {
        announcer(`${option.label} – picked. Next: ${option.next.question}`);
        return;
      }
      announcer(`${option.label} – picked. ${agentName(decision.agent)} goes ahead.`);
      void props.onChoose?.(decision, { index: at, option });
      settle(decision, RESOLVE_PICK_MS);
    };

    const send = () => {
      const text = other.value.trim();
      const decision = current.value;
      if (!decision || text.length === 0 || activePicked.value) return;
      const key = keyOf(decision);
      const agent = agentName(decision.agent);
      press("send");
      picked.value = { id: key, i: decision.options.length, other: text };
      announcer(`Sent to the ${agent.toLowerCase()}: ${text}`);
      void (async () => {
        const result = await props.onChoose?.(decision, { other: text });
        later(() => {
          const answer = result || "Got it – I'll take it from here.";
          const at = picked.value;
          if (at && at.id === key) picked.value = { ...at, answer };
          announcer(`${agent}: ${answer}`);
        }, ANSWER_MS);
        settle(decision, RESOLVE_OTHER_MS);
      })();
    };

    const navigate = (delta: number) => {
      if (pending.value.length < 2 || !current.value || activePicked.value) return;
      cursor.value = (shown.value + delta + pending.value.length) % pending.value.length;
      hot.value = null;
      tipHover.value = null;
      tipKey.value = null;
      otherOpen.value = false;
      other.value = "";
      pressed.value = null;
    };

    const cycleTip = () => {
      if (notes.value.length === 0) return;
      const at = tipKey.value;
      tipKey.value = at === null ? 0 : at + 1 >= notes.value.length ? null : at + 1;
    };

    const closeOther = () => {
      otherOpen.value = false;
      hot.value = null;
      focusRoot();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || !current.value) return;
      const target = event.target;
      if (target instanceof HTMLElement && target.closest("textarea, input")) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const act = (run: () => void) => {
        event.preventDefault();
        run();
      };
      const digit = Number(event.key);
      const limit = awaiting.value
        ? awaiting.value.options.length
        : current.value.options.length + (props.allowOther ? 1 : 0);
      if (digit >= 1 && digit <= limit) return act(() => choose(digit - 1));
      const key = event.key.toLowerCase();
      if (key === "arrowright" || key === "j") return act(() => navigate(1));
      if (key === "arrowleft" || key === "k") return act(() => navigate(-1));
      if (key === "f") return act(cycleTip);
      if (key === "escape") {
        return act(() => {
          if (tipKey.value === null) otherOpen.value = false;
          else tipKey.value = null;
        });
      }
    };

    expose({
      hover: (at: number | null) => {
        if (!activePicked.value || awaiting.value) hot.value = at;
      },
      choose,
      setOther: (text: string) => {
        otherOpen.value = true;
        other.value = text;
      },
      send,
      next: () => navigate(1),
      previous: () => navigate(-1),
      peek: (at: number | null) => {
        tipKey.value = at;
      },
    } satisfies DecisionTreeHandle);

    onMounted(() => {
      const root = rootRef.value;
      if (root) {
        const update = () => {
          narrow.value = root.clientWidth < NARROW_AT;
        };
        update();
        if (typeof ResizeObserver === "function") {
          const observer = new ResizeObserver(update);
          observer.observe(root);
          onBeforeUnmount(() => observer.disconnect());
        }
      }
    });

    watch(
      otherOpen,
      (open) => {
        if (open) inputRef.value?.$el?.focus({ preventScroll: true });
      },
      { flush: "post" },
    );

    const resizeOther = () => {
      if (!otherOpen.value) return;
      const grow = growRef.value;
      const mirror = mirrorRef.value;
      const input = inputRef.value?.$el;
      if (!grow || !mirror || !input) return;
      const height = Math.min(Math.max(mirror.offsetHeight, 52), 72);
      if (grow.style.height.length === 0) grow.style.height = "32px";
      grow.style.height = `${height}px`;
      const overflow = mirror.offsetHeight > 72;
      input.style.overflowY = overflow ? "auto" : "hidden";
      if (overflow) input.scrollTop = input.scrollHeight;
    };
    watch([otherOpen, other], resizeOther, { flush: "post" });

    const placeTip = () => {
      const tip = tipRef.value;
      const body = bodyRef.value;
      const index = tipIndex.value;
      const mark = index === null ? undefined : flagRefs.get(index);
      if (!tip || !body || !mark) return;
      const bodyRect = body.getBoundingClientRect();
      const scale = body.offsetWidth ? bodyRect.width / body.offsetWidth : 1;
      const rects = mark.getClientRects();
      const first = rects[0] ?? mark.getBoundingClientRect();
      const last = rects[rects.length - 1] ?? first;
      const width = tip.offsetWidth;
      const height = tip.offsetHeight;
      const top = (first.top - bodyRect.top) / scale;
      const bottom = (last.bottom - bodyRect.top) / scale;
      const center = (first.left + first.width / 2 - bodyRect.left) / scale;
      const above = bottom + 8 + height > body.offsetHeight - 4 && top - height - 8 >= 4;
      const left = Math.max(10, Math.min(center - width / 2, body.offsetWidth - width - 10));
      tip.style.top = `${above ? top - height - 8 : bottom + 8}px`;
      tip.style.left = `${left}px`;
      tip.style.setProperty("--x", `${center - left}px`);
      tip.dataset.side = above ? "above" : "below";
    };
    watch(tipIndex, placeTip, { flush: "post" });

    const measure = () => {
      const tree = treeRef.value;
      const decision = current.value;
      if (!tree || !decision) return;
      const offset = (element: HTMLElement) => {
        let left = 0;
        let top = 0;
        let node: HTMLElement | null = element;
        while (node) {
          left += node.offsetLeft;
          top += node.offsetTop;
          const up: Element | null = node.offsetParent;
          node = up instanceof HTMLElement ? up : null;
        }
        return { left, top };
      };
      const origin = offset(tree);
      const box = (element: HTMLElement | undefined): Box | null => {
        if (!element || !element.offsetParent) return null;
        const spot = offset(element);
        return {
          l: spot.left - origin.left,
          t: spot.top - origin.top,
          r: spot.left - origin.left + element.offsetWidth,
          b: spot.top - origin.top + element.offsetHeight,
          h: element.offsetHeight,
        };
      };
      const map: PathGeo[] = [];
      const root = box(nodeRefs.get("root"));
      if (!root) return;
      const count = decision.options.length + (props.allowOther ? 1 : 0);
      for (let i = 0; i < count; i += 1) {
        const option = box(nodeRefs.get(`opt:${i}`));
        if (!option) continue;
        const target = i === decision.options.length ? option.t + 18 : option.t + option.h / 2;
        map.push({
          id: `b${i}`,
          b: i,
          kind: "branch",
          d: narrow.value
            ? narrowWire(root.l + 18, root.b, option.l, option.t + Math.min(18, option.h / 2))
            : wideWire(root.r, root.t + root.h / 2, option.l, target),
        });
        const leaf = box(nodeRefs.get(`leaf:${i}`)) ?? box(nodeRefs.get(`subq:${i}`));
        if (leaf) {
          map.push({
            id: `l${i}`,
            b: i,
            kind: "leaf",
            d: narrow.value
              ? narrowWire(option.l + 16, option.b, leaf.l, leaf.t + Math.min(14, leaf.h / 2))
              : wideWire(option.r, option.t + option.h / 2, leaf.l, leaf.t + leaf.h / 2),
          });
        }
        const subQuestion = box(nodeRefs.get(`subq:${i}`));
        const subs = decision.options[i]?.next?.options ?? [];
        if (subQuestion) {
          subs.forEach((_, j) => {
            const sub = box(nodeRefs.get(`sopt:${i}:${j}`));
            if (!sub) return;
            map.push({
              id: `s${i}-${j}`,
              b: i,
              s: j,
              kind: "sub",
              d: narrowWire(
                subQuestion.l + 14,
                subQuestion.b,
                sub.l,
                sub.t + Math.min(16, sub.h / 2),
              ),
            });
          });
        }
      }
      const out = nodeRefs.get("out");
      const active = activePicked.value;
      if (out && active) {
        const subBox =
          active.j === undefined ? null : box(nodeRefs.get(`sopt:${active.i}:${active.j}`));
        const source =
          subBox ?? box(nodeRefs.get(`leaf:${active.i}`)) ?? box(nodeRefs.get(`opt:${active.i}`));
        if (source) {
          if (active.other !== undefined && !narrow.value) {
            out.style.left = `${source.r + 24}px`;
            out.style.maxWidth = `${Math.max(120, Math.min(280, tree.clientWidth - (source.r + 24)))}px`;
            out.style.top = `${source.t}px`;
            const outBox = box(out);
            if (outBox) {
              map.push({
                id: "o",
                b: active.i,
                kind: "out",
                d: wideWire(source.r, source.t + 18, outBox.l, outBox.t + 18),
              });
            }
          } else {
            out.style.left = `${source.l + 24}px`;
            out.style.maxWidth = `${Math.max(120, Math.min(280, tree.clientWidth - (source.l + 24)))}px`;
            out.style.top = `${source.b + 14}px`;
            const outBox = box(out);
            if (outBox) {
              map.push({
                id: "o",
                b: active.i,
                kind: "out",
                d: narrowWire(
                  source.l + 12,
                  source.b,
                  outBox.l,
                  outBox.t + Math.min(16, outBox.h / 2),
                ),
              });
            }
          }
        }
      }
      const next = JSON.stringify(map);
      if (JSON.stringify(paths.value) !== next) paths.value = map;
      if (size.value.w !== tree.scrollWidth || size.value.h !== tree.scrollHeight) {
        size.value = { w: tree.scrollWidth, h: tree.scrollHeight };
      }
      treeObserver?.disconnect();
      if (typeof ResizeObserver === "function") {
        treeObserver = new ResizeObserver(measure);
        treeObserver.observe(tree);
        for (const node of nodeRefs.values()) treeObserver.observe(node);
      }
    };

    onMounted(measure);
    watch([current, activePicked, cursor, narrow, () => props.allowOther], measure, {
      flush: "post",
    });

    const branchCount = computed(() => (current.value ? current.value.options.length : 0));
    const otherIndex = computed(() => branchCount.value);
    const hintMax = computed(() => Math.min(9, branchCount.value + (props.allowOther ? 1 : 0)));
    const pagerSkip = computed(() =>
      Math.max(0, Math.min(shown.value - 3, pending.value.length - 8)),
    );
    const noteCursor = { n: 0 };

    const renderEffects = (effects: DecisionText[], prefix: string): VNode =>
      h(
        "span",
        { class: "ui-dctc__lines" },
        effects.map((effect, at) => {
          const parts =
            typeof effect === "string" ? [effect] : Array.isArray(effect) ? effect : [effect];
          return h(
            "span",
            { class: "ui-dctc__effect", dir: "auto", key: `${prefix}-${at}` },
            parts.map((part, token) => {
              if (typeof part === "string") return h("span", { key: token }, part);
              const index = noteCursor.n;
              noteCursor.n += 1;
              const active = tipIndex.value === index && noteVisible.value;
              return h(
                "mark",
                {
                  key: `${prefix}-${at}-${token}`,
                  ref: (element: unknown) => {
                    const instance = element as { $el?: HTMLElement } | null;
                    const node =
                      instance && typeof instance === "object" && "$el" in instance
                        ? (instance.$el ?? null)
                        : (instance as HTMLElement | null);
                    if (node) flagRefs.set(index, node);
                    else flagRefs.delete(index);
                  },
                  class: "ui-dctc__flag",
                  tabindex: 0,
                  "data-on": active ? "" : undefined,
                  "aria-label": `${part.text} – the agent is unsure`,
                  "aria-describedby": active ? tipId : undefined,
                  onMouseenter: () => {
                    tipHover.value = index;
                  },
                  onMouseleave: () => {
                    if (tipHover.value === index) tipHover.value = null;
                  },
                  onFocusin: () => {
                    tipKey.value = index;
                  },
                  onFocusout: () => {
                    if (tipKey.value === index) tipKey.value = null;
                  },
                },
                part.text,
              );
            }),
          );
        }),
      );

    const dimRow = (at: number) =>
      activePicked.value ? activePicked.value.i !== at : hot.value !== null && hot.value !== at;

    const hotRow = (at: number) =>
      activePicked.value ? activePicked.value.i === at : hot.value === at;

    const liveRow = (at: number) =>
      Boolean(
        activePicked.value && activePicked.value.i === at && activePicked.value.other === undefined,
      );

    const hotSub = (at: number, sub: number) => {
      if (!liveRow(at) || !activePicked.value) return false;
      return activePicked.value.j === undefined ? hot.value === sub : activePicked.value.j === sub;
    };

    const softSub = (at: number, sub: number) => {
      if (!liveRow(at) || !activePicked.value) return false;
      return activePicked.value.j === undefined
        ? hot.value !== null && hot.value !== sub
        : activePicked.value.j !== sub;
    };

    const renderTree = (decision: Decision): VNode => {
      const options = decision.options;
      const active =
        activePicked.value && activePicked.value.id === currentKey.value
          ? activePicked.value
          : null;
      const isFinal = Boolean(active) && !awaiting.value;
      noteCursor.n = 0;
      return h(
        "div",
        {
          ref: treeRef,
          class: "ui-dctc__tree",
          "data-picked": active ? "" : undefined,
          "data-final": isFinal ? "" : undefined,
          "data-leaving": active?.leaving ? "" : undefined,
        },
        [
          h(
            "svg",
            {
              class: "ui-dctc__links",
              width: size.value.w,
              height: size.value.h,
              "aria-hidden": "true",
            },
            paths.value.map((path) => {
              const option = options[path.b];
              const sub = path.s === undefined ? undefined : option?.next?.options[path.s];
              const pick = path.s === undefined ? option?.pick : option?.pick && sub?.pick;
              const hotLink = path.s === undefined ? hotRow(path.b) : hotSub(path.b, path.s);
              const softLink = path.s !== undefined && softSub(path.b, path.s);
              return h("path", {
                key: path.id,
                pathLength: 1,
                d: path.d,
                class: "ui-dctc__link",
                "data-kind": path.kind,
                "data-pick": pick ? "" : undefined,
                "data-hot": hotLink ? "" : undefined,
                "data-dim": dimRow(path.b) ? "" : undefined,
                "data-soft": softLink ? "" : undefined,
                "data-live": path.s !== undefined && liveRow(path.b) ? "" : undefined,
                style: withVars({ "--i": path.b, "--j": path.s ?? 0 }),
              });
            }),
          ),
          h("div", { ref: register("root"), class: "ui-dctc__root" }, [
            decision.risk === "high" || decision.risk === "medium"
              ? h("span", { class: "ui-dctc__risk", "data-risk": decision.risk }, [
                  RISK_LABEL[decision.risk],
                ])
              : null,
            h("div", { class: "ui-dctc__who" }, [
              h("span", { class: "ui-dctc__avatar", "aria-hidden": "true" }, [
                decision.icon ?? initial(decision.agent),
              ]),
              h("span", { class: "ui-dctc__meta" }, [
                h("span", { class: "ui-dctc__agent", dir: "auto", title: decision.agent }, [
                  decision.agent,
                ]),
                decision.model
                  ? h("span", { class: "ui-dctc__model", title: decision.model }, [decision.model])
                  : null,
              ]),
            ]),
            h("h3", { class: "ui-dctc__q", dir: "auto" }, decision.question),
            decision.context
              ? h("p", { class: "ui-dctc__context", dir: "auto" }, decision.context)
              : null,
          ]),
          h("div", { class: "ui-dctc__branches", role: "group", "aria-label": GROUP_LABEL }, [
            ...options.map((option, at) => {
              const sub = option.next;
              return h(
                "div",
                {
                  key: option.label,
                  class: "ui-dctc__row",
                  style: withVars({ "--i": at }),
                  "data-dim": dimRow(at) ? "" : undefined,
                  onMouseenter: () => {
                    if (!active) hot.value = at;
                  },
                  onMouseleave: () => {
                    if (!active && !otherOpen.value) hot.value = null;
                  },
                },
                [
                  h(
                    Button,
                    {
                      unstyled: true,
                      ref: register(`opt:${at}`),
                      type: "button",
                      className: "ui-dctc__opt",
                      "data-pick": option.pick ? "" : undefined,
                      "data-hot": hotRow(at) ? "" : undefined,
                      "data-pressed": pressed.value === `opt:${at}` ? "" : undefined,
                      disabled: Boolean(active),
                      "aria-keyshortcuts": at < 9 ? String(at + 1) : undefined,
                      "aria-label": `${option.label}${option.pick ? " – the agent's pick" : ""}`,
                      onClick: () => choose(at),
                    },
                    () => [
                      h(
                        "kbd",
                        { class: "ui-dctc__kbd", "data-off": at > 8 ? "" : undefined },
                        at + 1,
                      ),
                      h(Label, { option }),
                      option.pick ? h("span", { class: "ui-dctc__pick" }, "Agent's pick") : null,
                    ],
                  ),
                  sub
                    ? h(
                        "div",
                        {
                          class: "ui-dctc__sub",
                          "data-live": liveRow(at) ? "" : undefined,
                          "data-asking": liveRow(at) && awaiting.value ? "" : undefined,
                        },
                        [
                          h(
                            "div",
                            { ref: register(`subq:${at}`), class: "ui-dctc__subq", dir: "auto" },
                            [
                              sub.question,
                              h("span", { class: "ui-dctc__more" }, [
                                `${sub.options.length} options`,
                              ]),
                            ],
                          ),
                          h(
                            "div",
                            {
                              class: "ui-dctc__subopts",
                              role: "group",
                              "aria-label": sub.question,
                            },
                            sub.options.map((subOption, subAt) => {
                              const enabled = liveRow(at) && Boolean(awaiting.value);
                              return h(
                                Button,
                                {
                                  unstyled: true,
                                  key: subOption.label,
                                  ref: register(`sopt:${at}:${subAt}`),
                                  type: "button",
                                  className: "ui-dctc__sopt",
                                  "data-pick": option.pick && subOption.pick ? "" : undefined,
                                  "data-hot": hotSub(at, subAt) ? "" : undefined,
                                  "data-soft": softSub(at, subAt) ? "" : undefined,
                                  "data-pressed":
                                    pressed.value === `sopt:${at}:${subAt}` ? "" : undefined,
                                  style: withVars({ "--j": subAt }),
                                  disabled: !enabled,
                                  tabindex: enabled ? undefined : -1,
                                  "aria-keyshortcuts": enabled ? String(subAt + 1) : undefined,
                                  "aria-label": `${subOption.label}${
                                    option.pick && subOption.pick ? " – the agent's pick" : ""
                                  }`,
                                  onMouseenter: () => {
                                    if (enabled) hot.value = subAt;
                                  },
                                  onMouseleave: () => {
                                    if (enabled) hot.value = null;
                                  },
                                  onClick: () => choose(subAt),
                                },
                                () => [
                                  h("span", { class: "ui-dctc__sopt-top" }, [
                                    enabled ? h("kbd", { class: "ui-dctc__kbd" }, subAt + 1) : null,
                                    h(Label, { option: subOption }),
                                    option.pick && subOption.pick
                                      ? h("span", { class: "ui-dctc__pick" }, "Agent's pick")
                                      : null,
                                  ]),
                                  subOption.effects?.length || subOption.apps?.length
                                    ? h("span", { class: "ui-dctc__sopt-effects" }, [
                                        subOption.effects?.length
                                          ? renderEffects(
                                              subOption.effects,
                                              `${currentKey.value}-${at}-${subAt}`,
                                            )
                                          : null,
                                        h(AppIcons, { apps: subOption.apps }),
                                      ])
                                    : null,
                                ],
                              );
                            }),
                          ),
                        ],
                      )
                    : option.effects?.length || option.apps?.length
                      ? h("div", { ref: register(`leaf:${at}`), class: "ui-dctc__leaf" }, [
                          option.effects?.length
                            ? renderEffects(option.effects, `${currentKey.value}-${at}`)
                            : null,
                          h(AppIcons, { apps: option.apps }),
                        ])
                      : null,
                ],
              );
            }),
            props.allowOther
              ? h(
                  "div",
                  {
                    key: "other",
                    class: "ui-dctc__row",
                    style: withVars({ "--i": otherIndex.value }),
                    "data-dim": dimRow(otherIndex.value) ? "" : undefined,
                    onMouseenter: () => {
                      if (!active) hot.value = otherIndex.value;
                    },
                    onMouseleave: () => {
                      if (!active && !otherOpen.value) hot.value = null;
                    },
                  },
                  [
                    h(
                      "div",
                      {
                        ref: register(`opt:${otherIndex.value}`),
                        class: "ui-dctc__opt",
                        "data-other": "",
                        "data-open":
                          otherOpen.value || active?.other !== undefined ? "" : undefined,
                        "data-hot": hotRow(otherIndex.value) ? "" : undefined,
                      },
                      [
                        active?.other !== undefined
                          ? h("span", { class: "ui-dctc__said", dir: "auto" }, [active.other])
                          : otherOpen.value
                            ? h("div", { ref: growRef, class: "ui-dctc__grow" }, [
                                h(
                                  "span",
                                  {
                                    ref: mirrorRef,
                                    class: "ui-dctc__mirror",
                                    "aria-hidden": "true",
                                  },
                                  [other.value || "Tell the agent what to do instead…", "\u200b"],
                                ),
                                h(Textarea, {
                                  unstyled: true,
                                  ref: (node: unknown) => {
                                    inputRef.value = node as { $el?: HTMLTextAreaElement } | null;
                                    if (!node) inputRef.value = null;
                                  },
                                  className: "ui-dctc__input",
                                  value: other.value,
                                  rows: 2,
                                  placeholder: "Tell the agent what to do instead…",
                                  "aria-label": `Your own instruction for the ${agentName(decision.agent).toLowerCase()} – Enter sends, Shift+Enter for a new line`,
                                  onValueChange: (next: string) => {
                                    other.value = next;
                                  },
                                  onKeydown: (event: KeyboardEvent) => {
                                    if (event.key === "Escape") {
                                      event.stopPropagation();
                                      closeOther();
                                      return;
                                    }
                                    if (
                                      event.key === "Enter" &&
                                      !event.shiftKey &&
                                      !event.isComposing
                                    ) {
                                      event.preventDefault();
                                      send();
                                    }
                                  },
                                }),
                              ])
                            : h(
                                Button,
                                {
                                  unstyled: true,
                                  type: "button",
                                  className: "ui-dctc__other",
                                  "data-pressed": pressed.value === "other" ? "" : undefined,
                                  disabled: Boolean(active),
                                  "aria-keyshortcuts":
                                    otherIndex.value < 9 ? String(otherIndex.value + 1) : undefined,
                                  onClick: () => choose(otherIndex.value),
                                },
                                () => [
                                  h(
                                    "kbd",
                                    {
                                      class: "ui-dctc__kbd",
                                      "data-off": otherIndex.value > 8 ? "" : undefined,
                                    },
                                    otherIndex.value + 1,
                                  ),
                                  h("span", { class: "ui-dctc__label" }, "Other…"),
                                ],
                              ),
                      ],
                    ),
                  ],
                )
              : null,
          ]),
          isFinal && active
            ? h(
                "div",
                {
                  ref: register("out"),
                  class: "ui-dctc__out",
                  "data-kind": active.other === undefined ? "approved" : "replied",
                },
                [
                  active.other === undefined
                    ? h("span", { class: "ui-dctc__out-head" }, [
                        h(Check),
                        "Approved ",
                        h("span", { class: "ui-dctc__running" }, "· running"),
                      ])
                    : h("span", { class: "ui-dctc__out-head" }, [
                        h(Check),
                        `Sent to the ${agentName(decision.agent).toLowerCase()}`,
                      ]),
                  active.other !== undefined && active.answer
                    ? h("span", { class: "ui-dctc__answer" }, [active.answer])
                    : active.other !== undefined
                      ? h(
                          "span",
                          {
                            class: "ui-dctc__typing",
                            "aria-label": `${decision.agent} is typing`,
                          },
                          [h("span"), h("span"), h("span")],
                        )
                      : null,
                ],
              )
            : null,
        ],
      );
    };

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const classValue = cn("ui-dctc", props.className, attrClass as string | undefined);
      return h(
        "div",
        {
          ...rest,
          ref: rootRef,
          class: classValue,
          tabindex: -1,
          onKeydown: onKeyDown,
          onMousedown: (event: MouseEvent) => {
            const target = event.target;
            if (
              target instanceof HTMLElement &&
              target.closest("button, a, input, textarea, mark")
            ) {
              return;
            }
            focusRoot();
          },
        },
        [
          h("header", { class: "ui-dctc__head" }, [
            h("span", { class: "ui-dctc__mark" }, [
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
                    cx: "3.5",
                    cy: "8",
                    r: "2",
                    stroke: "currentColor",
                    "stroke-width": "1.4",
                  }),
                  h("circle", {
                    cx: "12.5",
                    cy: "3.5",
                    r: "2",
                    stroke: "currentColor",
                    "stroke-width": "1.4",
                  }),
                  h("circle", {
                    cx: "12.5",
                    cy: "12.5",
                    r: "2",
                    stroke: "currentColor",
                    "stroke-width": "1.4",
                  }),
                  h("path", {
                    d: "M5.5 8H7.5C8.3 8 8.5 7.6 8.5 6.8V5C8.5 4 9 3.5 10 3.5H10.5M8.5 8.2V11C8.5 12 9 12.5 10 12.5H10.5",
                    stroke: "currentColor",
                    "stroke-linecap": "round",
                    "stroke-width": "1.4",
                  }),
                ],
              ),
            ]),
            h("span", { class: "ui-dctc__heading", title: props.title }, props.title),
            h("span", { class: "ui-dctc__count" }, [
              pending.value.length
                ? `${NUMBER.format(pending.value.length)} waiting for you`
                : `${NUMBER.format(decided.value)} of ${NUMBER.format(props.decisions.length)} decided`,
            ]),
            current.value && pending.value.length > 1
              ? h(
                  "span",
                  {
                    class: "ui-dctc__pager",
                    "aria-label": `Decision ${NUMBER.format(shown.value + 1)} of ${NUMBER.format(
                      pending.value.length,
                    )}`,
                  },
                  [
                    h(
                      "span",
                      { class: "ui-dctc__dots", "aria-hidden": "true" },
                      pending.value
                        .slice(pagerSkip.value, pagerSkip.value + 8)
                        .map((decision, at) =>
                          h("span", {
                            key: keyOf(decision),
                            "data-on": pagerSkip.value + at === shown.value ? "" : undefined,
                          }),
                        ),
                    ),
                    h("span", { class: "ui-dctc__of" }, [
                      `${NUMBER.format(shown.value + 1)} of ${NUMBER.format(pending.value.length)}`,
                    ]),
                  ],
                )
              : null,
          ]),
          h(
            "div",
            {
              class: "ui-dctc__body",
              ref: bodyRef,
              "data-narrow": narrow.value ? "" : undefined,
            },
            [
              current.value
                ? renderTree(current.value)
                : h("div", { class: "ui-dctc__empty" }, [
                    h("span", { class: "ui-dctc__empty-mark" }, [h(EmptyMark)]),
                    h("b", null, "All decided"),
                    h("span", null, "New decisions from your agents show up here."),
                  ]),
              note.value
                ? h(
                    "div",
                    {
                      ref: tipRef,
                      id: tipId,
                      role: "tooltip",
                      class: "ui-dctc__tip",
                      key: tipIndex.value ?? -1,
                    },
                    [
                      h("span", { class: "ui-dctc__tip-head" }, [
                        h(
                          "svg",
                          {
                            viewBox: "0 0 24 24",
                            width: "12",
                            height: "12",
                            fill: "none",
                            "aria-hidden": "true",
                          },
                          [
                            h("path", {
                              d: "M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z",
                              stroke: "currentColor",
                              "stroke-linecap": "round",
                              "stroke-linejoin": "round",
                              "stroke-width": "1.8",
                            }),
                            h("path", {
                              d: "M12 9V13",
                              stroke: "currentColor",
                              "stroke-linecap": "round",
                              "stroke-linejoin": "round",
                              "stroke-width": "2",
                            }),
                            h("path", {
                              d: "M12 16.8V17",
                              stroke: "currentColor",
                              "stroke-linecap": "round",
                              "stroke-linejoin": "round",
                              "stroke-width": "2.4",
                            }),
                          ],
                        ),
                        "Agent's note",
                      ]),
                      h("p", null, note.value.note),
                      note.value.source
                        ? h("span", { class: "ui-dctc__tip-source" }, [note.value.source])
                        : null,
                    ],
                  )
                : null,
              current.value && awaiting.value
                ? h("p", { class: "ui-dctc__hint", "aria-hidden": "true", key: "then" }, [
                    "Then ",
                    h("kbd", { class: "ui-dctc__kbd" }, 1),
                    "–",
                    h("kbd", { class: "ui-dctc__kbd" }, Math.min(9, awaiting.value.options.length)),
                  ])
                : null,
              current.value && !activePicked.value
                ? h("p", { class: "ui-dctc__hint", "aria-hidden": "true" }, [
                    "Pick a branch ",
                    h("kbd", { class: "ui-dctc__kbd" }, 1),
                    "–",
                    h("kbd", { class: "ui-dctc__kbd" }, hintMax.value),
                    pending.value.length > 1
                      ? [h("span", null, "·"), " next ", h("kbd", { class: "ui-dctc__kbd" }, "→")]
                      : null,
                  ])
                : null,
            ],
          ),
          h(
            "div",
            { class: "ui-dctc__sr", "aria-live": "polite", "aria-atomic": "true" },
            live.value,
          ),
        ],
      );
    };
  },
});
