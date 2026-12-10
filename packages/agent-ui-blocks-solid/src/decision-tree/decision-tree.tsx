/* oxlint-disable typescript/no-unnecessary-type-assertion typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/decision-tree/decision-tree.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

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
  icon?: JSX.Element;
  apps?: JSX.Element[];
  next?: DecisionAsk;
}

export type DecisionRisk = "high" | "medium" | "low";

export interface Decision {
  id: string;
  question: string;
  context?: string;
  agent: string;
  model?: string;
  icon?: JSX.Element;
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
  ref?: { current: DecisionTreeHandle | null } | ((handle: DecisionTreeHandle | null) => void);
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

function Check(props: { size?: number }): JSX.Element {
  const size = (): number => (props.size === undefined ? 16 : props.size);
  return (
    <svg width={size()} height={size()} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 14L8.5 17.5L19 6.5"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      />
    </svg>
  );
}

function EmptyMark(): JSX.Element {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18.9905 19H19M18.9905 19C18.3678 19.6175 17.2393 19.4637 16.4479 19.4637C15.4765 19.4637 15.0087 19.6537 14.3154 20.347C13.7251 20.9374 12.9337 22 12 22C11.0663 22 10.2749 20.9374 9.68457 20.347C8.99128 19.6537 8.52349 19.4637 7.55206 19.4637C6.76068 19.4637 5.63218 19.6175 5.00949 19C4.38181 18.3776 4.53628 17.2444 4.53628 16.4479C4.53628 15.4414 4.31616 14.9786 3.59938 14.2618C2.53314 13.1956 2.00002 12.6624 2 12C2.00001 11.3375 2.53312 10.8044 3.59935 9.73817C4.2392 9.09832 4.53628 8.46428 4.53628 7.55206C4.53628 6.76065 4.38249 5.63214 5 5.00944C5.62243 4.38178 6.7556 4.53626 7.55208 4.53626C8.46427 4.53626 9.09832 4.2392 9.73815 3.59937C10.8044 2.53312 11.3375 2 12 2C12.6625 2 13.1956 2.53312 14.2618 3.59937C14.9015 4.23907 15.5355 4.53626 16.4479 4.53626C17.2393 4.53626 18.3679 4.38247 18.9906 5C19.6182 5.62243 19.4637 6.75559 19.4637 7.55206C19.4637 8.55858 19.6839 9.02137 20.4006 9.73817C21.4669 10.8044 22 11.3375 22 12C22 12.6624 21.4669 13.1956 20.4006 14.2618C19.6838 14.9786 19.4637 15.4414 19.4637 16.4479C19.4637 17.2444 19.6182 18.3776 18.9905 19Z"
        stroke="currentColor"
        stroke-width="1.6"
      />
      <path
        d="M9 12.8929C9 12.8929 10.2 13.5447 10.8 14.5C10.8 14.5 12.6 10.75 15 9.5"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.6"
      />
    </svg>
  );
}

function Label(props: { option: DecisionOption }): JSX.Element {
  return (
    <span class="ui-dctc__label">
      {props.option.icon ? (
        <span class="ui-dctc__icon" aria-hidden="true">
          {props.option.icon}
        </span>
      ) : null}
      <span class="ui-dctc__label-text" dir="auto">
        {props.option.label}
      </span>
    </span>
  );
}

function AppIcons(props: { apps: JSX.Element[] | undefined }): JSX.Element {
  if (!props.apps?.length) return null as unknown as JSX.Element;
  return (
    <span class="ui-dctc__apps" aria-hidden="true">
      {props.apps.map((app) => (
        <span class="ui-dctc__app">{app}</span>
      ))}
    </span>
  );
}

export function DecisionTree(props: DecisionTreeProps): JSX.Element {
  const tipId = `${createUniqueId()}-tip`;
  let rootRef: HTMLDivElement | undefined;
  let bodyRef: HTMLDivElement | undefined;
  let treeRef: HTMLDivElement | undefined;
  let tipRef: HTMLDivElement | undefined;
  let inputRef: HTMLTextAreaElement | undefined;
  let growRef: HTMLDivElement | undefined;
  let mirrorRef: HTMLSpanElement | undefined;
  const nodeRefs = new Map<string, HTMLElement>();
  const flagRefs = new Map<number, HTMLElement>();
  const timers: number[] = [];

  const later = (run: () => void, ms: number): void => {
    timers.push(window.setTimeout(run, ms));
  };

  const [done, setDone] = createSignal<Record<string, boolean>>({});
  const [cursor, setCursor] = createSignal(0);
  const [picked, setPicked] = createSignal<Picked | null>(null);
  const [hot, setHot] = createSignal<number | null>(null);
  const [tipHover, setTipHover] = createSignal<number | null>(null);
  const [tipKey, setTipKey] = createSignal<number | null>(null);
  const [pressed, setPressed] = createSignal<string | null>(null);
  const [otherOpen, setOtherOpen] = createSignal(false);
  const [other, setOtherValue] = createSignal("");
  const [live, setLive] = createSignal("");
  const [narrow, setNarrow] = createSignal(false);
  const [paths, setPaths] = createSignal<PathGeo[]>([]);
  const [size, setSize] = createSignal({ w: 0, h: 0 });

  const allowOther = (): boolean => (props.allowOther === undefined ? true : props.allowOther);
  const title = (): string => (props.title === undefined ? "Decisions" : props.title);

  const keys = createMemo(() => {
    const keyed = new Map<Decision, string>();
    const seen = new Map<string, number>();
    for (const decision of props.decisions) {
      const repeat = seen.get(decision.id) ?? 0;
      seen.set(decision.id, repeat + 1);
      keyed.set(decision, repeat ? `${decision.id}#${repeat}` : decision.id);
    }
    return keyed;
  });
  const keyOf = (decision: Decision): string => keys().get(decision) ?? decision.id;

  const pending = createMemo(() => {
    const decided = done();
    return props.decisions.filter((decision) => !decided[keyOf(decision)]);
  });
  const shown = createMemo(() => Math.min(cursor(), pending().length - 1));
  const current = createMemo(() => {
    const at = shown();
    return at >= 0 ? pending()[at] : undefined;
  });
  const currentKey = createMemo(() => {
    const decision = current();
    return decision ? keyOf(decision) : "";
  });
  const activePicked = createMemo(() => {
    const record = picked();
    return record && record.id === currentKey() ? record : null;
  });
  const awaiting = createMemo(() => {
    const record = activePicked();
    if (!record || record.other !== undefined || record.j !== undefined) return undefined;
    return current()?.options[record.i]?.next;
  });
  const decided = (): number => Object.keys(done()).length;
  const notes = createMemo(() => {
    const decision = current();
    return decision ? decisionNotes(decision) : [];
  });
  const tipIndex = (): number | null => tipHover() ?? tipKey();
  const noteVisible = (): boolean =>
    tipIndex() !== null && (!activePicked() || Boolean(awaiting()));
  const note = createMemo(() => {
    const at = tipIndex();
    return at === null || !noteVisible() ? undefined : notes()[at];
  });

  function announce(message: string): void {
    setLive(() => message);
  }

  function focusRoot(): void {
    requestAnimationFrame(() => rootRef?.focus({ preventScroll: true }));
  }

  function press(key: string): void {
    setPressed(() => key);
    later(() => setPressed((at) => (at === key ? null : at)), PRESS_MS);
  }

  function settle(decision: Decision, ms: number): void {
    const key = keyOf(decision);
    const leave = prefersReduced() ? 0 : LEAVE_MS;
    later(() => setPicked((at) => (at && at.id === key ? { ...at, leaving: true } : at)), ms);
    later(() => {
      setDone((at) => (at[key] ? at : { ...at, [key]: true }));
      setPicked((at) => (at && at.id === key ? null : at));
      setHot(null);
      setTipHover(null);
      setTipKey(null);
      setPressed(null);
      setOtherOpen(false);
      setOtherValue("");
      if (rootRef?.contains(document.activeElement)) focusRoot();
    }, ms + leave);
  }

  function choose(at: number): void {
    const decision = current();
    if (!decision) return;
    const key = keyOf(decision);
    const active = activePicked();
    const followUp = awaiting();
    if (followUp && active) {
      const option = followUp.options[at];
      if (!option) return;
      const parent = decision.options[active.i];
      if (!parent) return;
      press(`sopt:${active.i}:${at}`);
      setHot(null);
      setTipKey(null);
      setPicked({ ...active, j: at });
      announce(`${option.label} – picked. ${agentName(decision.agent)} goes ahead.`);
      void props.onChoose?.(decision, {
        index: active.i,
        option: parent,
        followUp: { index: at, option },
      });
      settle(decision, RESOLVE_PICK_MS);
      return;
    }
    if (active) return;
    if (allowOther() && at === decision.options.length) {
      press("other");
      setOtherOpen(true);
      setHot(at);
      requestAnimationFrame(() => inputRef?.focus({ preventScroll: true }));
      return;
    }
    const option = decision.options[at];
    if (!option) return;
    press(`opt:${at}`);
    setHot(null);
    setTipKey(null);
    setPicked({ id: key, i: at });
    if (option.next) {
      announce(`${option.label} – picked. Next: ${option.next.question}`);
      return;
    }
    announce(`${option.label} – picked. ${agentName(decision.agent)} goes ahead.`);
    void props.onChoose?.(decision, { index: at, option });
    settle(decision, RESOLVE_PICK_MS);
  }

  function send(): void {
    const text = other().trim();
    const decision = current();
    if (!decision || text.length === 0 || activePicked()) return;
    const key = keyOf(decision);
    const agent = agentName(decision.agent);
    press("send");
    setPicked({ id: key, i: decision.options.length, other: text });
    announce(`Sent to the ${agent.toLowerCase()}: ${text}`);
    void (async () => {
      const result = await props.onChoose?.(decision, { other: text });
      later(() => {
        const answer = result || "Got it – I'll take it from here.";
        setPicked((at) => (at && at.id === key ? { ...at, answer } : at));
        announce(`${agent}: ${answer}`);
      }, ANSWER_MS);
      settle(decision, RESOLVE_OTHER_MS);
    })();
  }

  function navigate(delta: number): void {
    const list = pending();
    if (list.length < 2 || !current() || activePicked()) return;
    setCursor(() => (shown() + delta + list.length) % list.length);
    setHot(null);
    setTipHover(null);
    setTipKey(null);
    setOtherOpen(false);
    setOtherValue("");
    setPressed(null);
  }

  function cycleTip(): void {
    const count = notes().length;
    if (count === 0) return;
    setTipKey((at) => (at === null ? 0 : at + 1 >= count ? null : at + 1));
  }

  function closeOther(): void {
    setOtherOpen(false);
    setHot(null);
    focusRoot();
  }

  function onKeyDown(event: KeyboardEvent & { currentTarget: HTMLElement }): void {
    if (event.defaultPrevented || event.isComposing || !current()) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("textarea, input")) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const act = (run: () => void): void => {
      event.preventDefault();
      run();
    };
    const digit = Number(event.key);
    const decision = current()!;
    const followUp = awaiting();
    const limit = followUp
      ? followUp.options.length
      : decision.options.length + (allowOther() ? 1 : 0);
    if (digit >= 1 && digit <= limit) return act(() => choose(digit - 1));
    const key = event.key.toLowerCase();
    if (key === "arrowright" || key === "j") return act(() => navigate(1));
    if (key === "arrowleft" || key === "k") return act(() => navigate(-1));
    if (key === "f") return act(cycleTip);
    if (key === "escape") {
      return act(() => (tipKey() === null ? setOtherOpen(false) : setTipKey(null)));
    }
  }

  onSettled(() => {
    const handle: DecisionTreeHandle = {
      hover: (at) => {
        if (!activePicked() || awaiting()) setHot(at);
      },
      choose,
      setOther: (text) => {
        setOtherOpen(true);
        setOtherValue(() => text);
      },
      send,
      next: () => navigate(1),
      previous: () => navigate(-1),
      peek: (at) => setTipKey(at),
    };
    const target = props.ref;
    if (typeof target === "function") target(handle);
    else if (target) target.current = handle;
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
      timers.length = 0;
      if (typeof target === "function") target(null);
      else if (target) target.current = null;
    };
  });

  onSettled(() => {
    const root = rootRef;
    if (!root) return undefined;
    const update = (): void => {
      setNarrow(() => root.clientWidth < NARROW_AT);
    };
    update();
    if (typeof ResizeObserver !== "function") return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(root);
    return () => observer.disconnect();
  });

  createEffect(
    () => [otherOpen(), other(), narrow(), currentKey()] as const,
    ([open, _text]) => {
      if (!open) return undefined;
      const grow = growRef;
      const mirror = mirrorRef;
      const input = inputRef;
      if (!grow || !mirror || !input) return undefined;
      const height = Math.min(Math.max(mirror.offsetHeight, 52), 72);
      if (grow.style.height.length === 0) grow.style.height = "32px";
      const frame = requestAnimationFrame(() => {
        grow.style.height = `${height}px`;
      });
      const overflow = mirror.offsetHeight > 72;
      input.style.overflowY = overflow ? "auto" : "hidden";
      if (overflow) input.scrollTop = input.scrollHeight;
      return () => cancelAnimationFrame(frame);
    },
  );

  createEffect(
    () => [tipIndex(), currentKey(), note(), narrow()] as const,
    ([tipAt]) => {
      const tip = tipRef;
      const body = bodyRef;
      const mark = tipAt === null ? undefined : flagRefs.get(tipAt);
      if (!tip || !body || !mark) return undefined;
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
      return undefined;
    },
  );

  const measurePaths = (
    decision: Decision | undefined,
    narrowNow: boolean,
    active: Picked | null,
    otherAllowed: boolean,
  ): void => {
    const tree = treeRef;
    if (!tree || !decision) return;
    const offset = (element: HTMLElement): { left: number; top: number } => {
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
    const count = decision.options.length + (otherAllowed ? 1 : 0);
    for (let i = 0; i < count; i += 1) {
      const option = box(nodeRefs.get(`opt:${i}`));
      if (!option) continue;
      const target = i === decision.options.length ? option.t + 18 : option.t + option.h / 2;
      map.push({
        id: `b${i}`,
        b: i,
        kind: "branch",
        d: narrowNow
          ? narrowWire(root.l + 18, root.b, option.l, option.t + Math.min(18, option.h / 2))
          : wideWire(root.r, root.t + root.h / 2, option.l, target),
      });
      const leaf = box(nodeRefs.get(`leaf:${i}`)) ?? box(nodeRefs.get(`subq:${i}`));
      if (leaf) {
        map.push({
          id: `l${i}`,
          b: i,
          kind: "leaf",
          d: narrowNow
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
    if (out && active) {
      const subBox =
        active.j === undefined ? null : box(nodeRefs.get(`sopt:${active.i}:${active.j}`));
      const source =
        subBox ?? box(nodeRefs.get(`leaf:${active.i}`)) ?? box(nodeRefs.get(`opt:${active.i}`));
      if (source) {
        if (active.other !== undefined && !narrowNow) {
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
    setPaths((at) => (JSON.stringify(at) === next ? at : map));
    setSize((at) =>
      at.w === tree.scrollWidth && at.h === tree.scrollHeight
        ? at
        : { w: tree.scrollWidth, h: tree.scrollHeight },
    );
  };

  createEffect(
    () =>
      [current(), narrow(), activePicked(), otherOpen(), other(), done(), allowOther()] as const,
    ([decision, isNarrow, active, , , , otherAllowed]) => {
      measurePaths(decision, isNarrow, active, otherAllowed);
      const tree = treeRef;
      if (!tree || typeof ResizeObserver !== "function") return undefined;
      const observer = new ResizeObserver(() =>
        measurePaths(current(), narrow(), activePicked(), allowOther()),
      );
      observer.observe(tree);
      for (const node of nodeRefs.values()) observer.observe(node);
      return () => observer.disconnect();
    },
  );

  const branchCount = (): number => {
    const decision = current();
    return decision ? decision.options.length : 0;
  };
  const otherIndex = (): number => branchCount();
  const hintMax = (): number => Math.min(9, branchCount() + (allowOther() ? 1 : 0));
  const pagerSkip = (): number => Math.max(0, Math.min(shown() - 3, pending().length - 8));

  function dimRow(at: number): boolean {
    const active = activePicked();
    const hovered = hot();
    return active ? active.i !== at : hovered !== null && hovered !== at;
  }

  function hotRow(at: number): boolean {
    const active = activePicked();
    return active ? active.i === at : hot() === at;
  }

  function liveRow(at: number): boolean {
    const active = activePicked();
    return Boolean(active && active.i === at && active.other === undefined);
  }

  function hotSub(at: number, sub: number): boolean {
    const active = activePicked();
    if (!liveRow(at) || !active) return false;
    return active.j === undefined ? hot() === sub : active.j === sub;
  }

  function softSub(at: number, sub: number): boolean {
    const active = activePicked();
    if (!liveRow(at) || !active) return false;
    return active.j === undefined ? hot() !== null && hot() !== sub : active.j !== sub;
  }

  function renderTree(decision: Decision): JSX.Element {
    const options = decision.options;
    const noteCursor = { n: 0 };

    function renderEffects(effects: DecisionText[], _prefix: string): JSX.Element {
      return (
        <span class="ui-dctc__lines">
          {effects.map((effect, _at) => {
            const parts =
              typeof effect === "string" ? [effect] : Array.isArray(effect) ? effect : [effect];
            return (
              <span class="ui-dctc__effect" dir="auto">
                {parts.map((part) => {
                  if (typeof part === "string") {
                    return <span>{part}</span>;
                  }
                  const index = noteCursor.n;
                  noteCursor.n += 1;
                  return (
                    <mark
                      ref={(element) => {
                        flagRefs.set(index, element);
                      }}
                      class="ui-dctc__flag"
                      tabindex={0}
                      data-on={tipIndex() === index && noteVisible() ? "" : undefined}
                      aria-label={`${part.text} – the agent is unsure`}
                      aria-describedby={tipIndex() === index && noteVisible() ? tipId : undefined}
                      onMouseEnter={() => setTipHover(index)}
                      onMouseLeave={() => setTipHover((value) => (value === index ? null : value))}
                      onFocusIn={() => setTipKey(index)}
                      onFocusOut={() => setTipKey((value) => (value === index ? null : value))}
                    >
                      {part.text}
                    </mark>
                  );
                })}
              </span>
            );
          })}
        </span>
      );
    }

    const active = (): Picked | null => activePicked();
    const isFinal = (): boolean => Boolean(active()) && !awaiting();

    return (
      <div
        ref={(node) => {
          treeRef = node;
        }}
        class="ui-dctc__tree"
        data-picked={active() ? "" : undefined}
        data-final={isFinal() ? "" : undefined}
        data-leaving={active()?.leaving ? "" : undefined}
      >
        <svg class="ui-dctc__links" width={size().w} height={size().h} aria-hidden="true">
          <For each={paths()}>
            {(path) => {
              const option = options[path.b];
              const sub = path.s === undefined ? undefined : option?.next?.options[path.s];
              const pick = path.s === undefined ? option?.pick : option?.pick && sub?.pick;
              return (
                <path
                  pathLength={1}
                  d={path.d}
                  class="ui-dctc__link"
                  data-kind={path.kind}
                  data-pick={pick ? "" : undefined}
                  data-hot={
                    (path.s === undefined ? hotRow(path.b) : hotSub(path.b, path.s))
                      ? ""
                      : undefined
                  }
                  data-dim={dimRow(path.b) ? "" : undefined}
                  data-soft={path.s !== undefined && softSub(path.b, path.s) ? "" : undefined}
                  data-live={path.s !== undefined && liveRow(path.b) ? "" : undefined}
                  style={withVars({ "--i": path.b, "--j": path.s ?? 0 })}
                />
              );
            }}
          </For>
        </svg>

        <div
          ref={(node) => {
            nodeRefs.set("root", node);
          }}
          class="ui-dctc__root"
        >
          {decision.risk === "high" || decision.risk === "medium" ? (
            <span class="ui-dctc__risk" data-risk={decision.risk}>
              {RISK_LABEL[decision.risk]}
            </span>
          ) : null}
          <div class="ui-dctc__who">
            <span class="ui-dctc__avatar" aria-hidden="true">
              {decision.icon ?? initial(decision.agent)}
            </span>
            <span class="ui-dctc__meta">
              <span class="ui-dctc__agent" dir="auto" title={decision.agent}>
                {decision.agent}
              </span>
              {decision.model ? (
                <span class="ui-dctc__model" title={decision.model}>
                  {decision.model}
                </span>
              ) : null}
            </span>
          </div>
          <h3 class="ui-dctc__q" dir="auto">
            {decision.question}
          </h3>
          {decision.context ? (
            <p class="ui-dctc__context" dir="auto">
              {decision.context}
            </p>
          ) : null}
        </div>

        <div class="ui-dctc__branches" role="group" aria-label={GROUP_LABEL}>
          <For each={options}>
            {(option, at) => {
              const sub = option.next;
              const row = (): number => at();
              return (
                <div
                  class="ui-dctc__row"
                  style={withVars({ "--i": row() })}
                  data-dim={dimRow(row()) ? "" : undefined}
                  onMouseEnter={() => {
                    if (!active()) setHot(row());
                  }}
                  onMouseLeave={() => {
                    if (!active() && !otherOpen()) setHot(null);
                  }}
                >
                  <Button
                    unstyled
                    ref={(node) => {
                      nodeRefs.set(`opt:${row()}`, node);
                    }}
                    type="button"
                    class="ui-dctc__opt"
                    data-pick={option.pick ? "" : undefined}
                    data-hot={hotRow(row()) ? "" : undefined}
                    data-pressed={pressed() === `opt:${row()}` ? "" : undefined}
                    disabled={Boolean(active())}
                    aria-keyshortcuts={row() < 9 ? String(row() + 1) : undefined}
                    aria-label={`${option.label}${option.pick ? " – the agent's pick" : ""}`}
                    onClick={() => choose(row())}
                  >
                    <kbd class="ui-dctc__kbd" data-off={row() > 8 ? "" : undefined}>
                      {row() + 1}
                    </kbd>
                    <Label option={option} />
                    {option.pick ? <span class="ui-dctc__pick">Agent's pick</span> : null}
                  </Button>

                  {sub ? (
                    <div
                      class="ui-dctc__sub"
                      data-live={liveRow(row()) ? "" : undefined}
                      data-asking={liveRow(row()) && awaiting() ? "" : undefined}
                    >
                      <div
                        ref={(node) => {
                          nodeRefs.set(`subq:${row()}`, node);
                        }}
                        class="ui-dctc__subq"
                        dir="auto"
                      >
                        {sub.question}
                        <span class="ui-dctc__more">{sub.options.length} options</span>
                      </div>
                      <div class="ui-dctc__subopts" role="group" aria-label={sub.question}>
                        <For each={sub.options}>
                          {(subOption, subAt) => {
                            const enabled = (): boolean => liveRow(row()) && Boolean(awaiting());
                            return (
                              <Button
                                unstyled
                                ref={(node) => {
                                  nodeRefs.set(`sopt:${row()}:${subAt()}`, node);
                                }}
                                type="button"
                                class="ui-dctc__sopt"
                                data-pick={option.pick && subOption.pick ? "" : undefined}
                                data-hot={hotSub(row(), subAt()) ? "" : undefined}
                                data-soft={softSub(row(), subAt()) ? "" : undefined}
                                data-pressed={
                                  pressed() === `sopt:${row()}:${subAt()}` ? "" : undefined
                                }
                                style={withVars({ "--j": subAt() })}
                                disabled={!enabled()}
                                tabindex={enabled() ? undefined : -1}
                                aria-keyshortcuts={enabled() ? String(subAt() + 1) : undefined}
                                aria-label={`${subOption.label}${option.pick && subOption.pick ? " – the agent's pick" : ""}`}
                                onMouseEnter={() => {
                                  if (enabled()) setHot(subAt());
                                }}
                                onMouseLeave={() => {
                                  if (enabled()) setHot(null);
                                }}
                                onClick={() => choose(subAt())}
                              >
                                <span class="ui-dctc__sopt-top">
                                  {enabled() ? <kbd class="ui-dctc__kbd">{subAt() + 1}</kbd> : null}
                                  <Label option={subOption} />
                                  {option.pick && subOption.pick ? (
                                    <span class="ui-dctc__pick">Agent's pick</span>
                                  ) : null}
                                </span>
                                {subOption.effects?.length || subOption.apps?.length ? (
                                  <span class="ui-dctc__sopt-effects">
                                    {subOption.effects?.length
                                      ? renderEffects(
                                          subOption.effects,
                                          `${currentKey()}-${row()}-${subAt()}`,
                                        )
                                      : null}
                                    <AppIcons apps={subOption.apps} />
                                  </span>
                                ) : null}
                              </Button>
                            );
                          }}
                        </For>
                      </div>
                    </div>
                  ) : option.effects?.length || option.apps?.length ? (
                    <div
                      ref={(node) => {
                        nodeRefs.set(`leaf:${row()}`, node);
                      }}
                      class="ui-dctc__leaf"
                    >
                      {option.effects?.length
                        ? renderEffects(option.effects, `${currentKey()}-${row()}`)
                        : null}
                      <AppIcons apps={option.apps} />
                    </div>
                  ) : null}
                </div>
              );
            }}
          </For>

          {allowOther() ? (
            <div
              class="ui-dctc__row"
              style={withVars({ "--i": otherIndex() })}
              data-dim={dimRow(otherIndex()) ? "" : undefined}
              onMouseEnter={() => {
                if (!active()) setHot(otherIndex());
              }}
              onMouseLeave={() => {
                if (!active() && !otherOpen()) setHot(null);
              }}
            >
              <div
                ref={(node) => {
                  nodeRefs.set(`opt:${otherIndex()}`, node);
                }}
                class="ui-dctc__opt"
                data-other=""
                data-open={otherOpen() || active()?.other !== undefined ? "" : undefined}
                data-hot={hotRow(otherIndex()) ? "" : undefined}
              >
                {active()?.other !== undefined ? (
                  <span class="ui-dctc__said" dir="auto">
                    {active()!.other}
                  </span>
                ) : otherOpen() ? (
                  <div
                    ref={(node) => {
                      growRef = node;
                    }}
                    class="ui-dctc__grow"
                  >
                    <span
                      ref={(node) => {
                        mirrorRef = node;
                      }}
                      class="ui-dctc__mirror"
                      aria-hidden="true"
                    >
                      {other() || "Tell the agent what to do instead…"}
                      {"\u200b"}
                    </span>
                    <Textarea
                      unstyled
                      ref={(node) => {
                        inputRef = node;
                      }}
                      class="ui-dctc__input"
                      value={other()}
                      rows={2}
                      placeholder="Tell the agent what to do instead…"
                      aria-label={`Your own instruction for the ${agentName(decision.agent).toLowerCase()} – Enter sends, Shift+Enter for a new line`}
                      onValueChange={(value) => setOtherValue(() => value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.stopPropagation();
                          closeOther();
                          return;
                        }
                        if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
                          event.preventDefault();
                          send();
                        }
                      }}
                    />
                  </div>
                ) : (
                  <Button
                    unstyled
                    type="button"
                    class="ui-dctc__other"
                    data-pressed={pressed() === "other" ? "" : undefined}
                    disabled={Boolean(active())}
                    aria-keyshortcuts={otherIndex() < 9 ? String(otherIndex() + 1) : undefined}
                    onClick={() => choose(otherIndex())}
                  >
                    <kbd class="ui-dctc__kbd" data-off={otherIndex() > 8 ? "" : undefined}>
                      {otherIndex() + 1}
                    </kbd>
                    <span class="ui-dctc__label">Other…</span>
                  </Button>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <Show when={isFinal() ? active() : null} keyed>
          {(outPicked) => (
            <div
              ref={(node) => {
                nodeRefs.set("out", node);
              }}
              class="ui-dctc__out"
              data-kind={outPicked.other === undefined ? "approved" : "replied"}
            >
              {outPicked.other === undefined ? (
                <span class="ui-dctc__out-head">
                  <Check />
                  Approved <span class="ui-dctc__running">· running</span>
                </span>
              ) : (
                <>
                  <span class="ui-dctc__out-head">
                    <Check />
                    Sent to the {agentName(decision.agent).toLowerCase()}
                  </span>
                  {outPicked.answer ? (
                    <span class="ui-dctc__answer">{outPicked.answer}</span>
                  ) : (
                    <span class="ui-dctc__typing" aria-label={`${decision.agent} is typing`}>
                      <span></span>
                      <span></span>
                      <span></span>
                    </span>
                  )}
                </>
              )}
            </div>
          )}
        </Show>
      </div>
    );
  }

  return (
    <div
      ref={(node) => {
        rootRef = node;
      }}
      class={cn("ui-dctc", props.className)}
      tabindex={-1}
      onKeyDown={onKeyDown}
      onMouseDown={(event) => {
        const target = event.target;
        if (target instanceof HTMLElement && target.closest("button, a, input, textarea, mark")) {
          return;
        }
        focusRoot();
      }}
    >
      <header class="ui-dctc__head">
        <span class="ui-dctc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="3.5" cy="8" r="2" stroke="currentColor" stroke-width="1.4" />
            <circle cx="12.5" cy="3.5" r="2" stroke="currentColor" stroke-width="1.4" />
            <circle cx="12.5" cy="12.5" r="2" stroke="currentColor" stroke-width="1.4" />
            <path
              d="M5.5 8H7.5C8.3 8 8.5 7.6 8.5 6.8V5C8.5 4 9 3.5 10 3.5H10.5M8.5 8.2V11C8.5 12 9 12.5 10 12.5H10.5"
              stroke="currentColor"
              stroke-linecap="round"
              stroke-width="1.4"
            />
          </svg>
        </span>
        <span class="ui-dctc__heading" title={title()}>
          {title()}
        </span>
        <span class="ui-dctc__count">
          {pending().length
            ? `${NUMBER.format(pending().length)} waiting for you`
            : `${NUMBER.format(decided())} of ${NUMBER.format(props.decisions.length)} decided`}
        </span>
        <Show when={current() && pending().length > 1}>
          <span
            class="ui-dctc__pager"
            aria-label={`Decision ${NUMBER.format(shown() + 1)} of ${NUMBER.format(pending().length)}`}
          >
            <span class="ui-dctc__dots" aria-hidden="true">
              <For each={pending().slice(pagerSkip(), pagerSkip() + 8)}>
                {(decision, at) => (
                  <span data-on={pagerSkip() + at() === shown() ? "" : undefined} />
                )}
              </For>
            </span>
            <span class="ui-dctc__of">
              {NUMBER.format(shown() + 1)} of {NUMBER.format(pending().length)}
            </span>
          </span>
        </Show>
      </header>

      <div
        class="ui-dctc__body"
        ref={(node) => {
          bodyRef = node;
        }}
        data-narrow={narrow() ? "" : undefined}
      >
        <Show
          when={current()}
          keyed
          fallback={
            <div class="ui-dctc__empty">
              <span class="ui-dctc__empty-mark">
                <EmptyMark />
              </span>
              <b>All decided</b>
              <span>New decisions from your agents show up here.</span>
            </div>
          }
        >
          {(decision) => renderTree(decision)}
        </Show>

        <Show when={note()} keyed>
          {(entry) => (
            <div
              ref={(node) => {
                tipRef = node;
              }}
              id={tipId}
              role="tooltip"
              class="ui-dctc__tip"
            >
              <span class="ui-dctc__tip-head">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" aria-hidden="true">
                  <path
                    d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="1.8"
                  />
                  <path
                    d="M12 9V13"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                  />
                  <path
                    d="M12 16.8V17"
                    stroke="currentColor"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2.4"
                  />
                </svg>
                Agent's note
              </span>
              <p>{entry.note}</p>
              {entry.source ? <span class="ui-dctc__tip-source">{entry.source}</span> : null}
            </div>
          )}
        </Show>

        <Show when={current() && awaiting()} keyed>
          {(followUp) => (
            <p class="ui-dctc__hint" aria-hidden="true">
              Then <kbd class="ui-dctc__kbd">1</kbd>–
              <kbd class="ui-dctc__kbd">{Math.min(9, followUp.options.length)}</kbd>
            </p>
          )}
        </Show>

        <Show when={Boolean(current()) && !activePicked()}>
          <p class="ui-dctc__hint" aria-hidden="true">
            Pick a branch <kbd class="ui-dctc__kbd">1</kbd>–
            <kbd class="ui-dctc__kbd">{hintMax()}</kbd>
            {pending().length > 1 ? (
              <>
                <span>·</span> next <kbd class="ui-dctc__kbd">→</kbd>
              </>
            ) : null}
          </p>
        </Show>
      </div>

      <div class="ui-dctc__sr" aria-live="polite" aria-atomic="true">
        {live()}
      </div>
    </div>
  );
}
