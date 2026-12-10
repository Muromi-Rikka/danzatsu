"use client";

/* eslint-disable react/no-array-index-key -- static decision lists keyed by position */

import {
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type Ref,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/decision-tree/decision-tree.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Textarea } from "@danzatsu/agent-ui/textarea";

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
  icon?: ReactNode;
  apps?: ReactNode[];
  next?: DecisionAsk;
}

export type DecisionRisk = "high" | "medium" | "low";

export interface Decision {
  id: string;
  question: string;
  context?: string;
  agent: string;
  model?: string;
  icon?: ReactNode;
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
  ref?: Ref<DecisionTreeHandle>;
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

function Check({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 14L8.5 17.5L19 6.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      ></path>
    </svg>
  );
}

function EmptyMark() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18.9905 19H19M18.9905 19C18.3678 19.6175 17.2393 19.4637 16.4479 19.4637C15.4765 19.4637 15.0087 19.6537 14.3154 20.347C13.7251 20.9374 12.9337 22 12 22C11.0663 22 10.2749 20.9374 9.68457 20.347C8.99128 19.6537 8.52349 19.4637 7.55206 19.4637C6.76068 19.4637 5.63218 19.6175 5.00949 19C4.38181 18.3776 4.53628 17.2444 4.53628 16.4479C4.53628 15.4414 4.31616 14.9786 3.59938 14.2618C2.53314 13.1956 2.00002 12.6624 2 12C2.00001 11.3375 2.53312 10.8044 3.59935 9.73817C4.2392 9.09832 4.53628 8.46428 4.53628 7.55206C4.53628 6.76065 4.38249 5.63214 5 5.00944C5.62243 4.38178 6.7556 4.53626 7.55208 4.53626C8.46427 4.53626 9.09832 4.2392 9.73815 3.59937C10.8044 2.53312 11.3375 2 12 2C12.6625 2 13.1956 2.53312 14.2618 3.59937C14.9015 4.23907 15.5355 4.53626 16.4479 4.53626C17.2393 4.53626 18.3679 4.38247 18.9906 5C19.6182 5.62243 19.4637 6.75559 19.4637 7.55206C19.4637 8.55858 19.6839 9.02137 20.4006 9.73817C21.4669 10.8044 22 11.3375 22 12C22 12.6624 21.4669 13.1956 20.4006 14.2618C19.6838 14.9786 19.4637 15.4414 19.4637 16.4479C19.4637 17.2444 19.6182 18.3776 18.9905 19Z"
        stroke="currentColor"
        strokeWidth="1.6"
      ></path>
      <path
        d="M9 12.8929C9 12.8929 10.2 13.5447 10.8 14.5C10.8 14.5 12.6 10.75 15 9.5"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.6"
      ></path>
    </svg>
  );
}

function Label({ option }: { option: DecisionOption }) {
  return (
    <span className="ui-dctc__label">
      {option.icon ? (
        <span className="ui-dctc__icon" aria-hidden="true">
          {option.icon}
        </span>
      ) : null}
      <span className="ui-dctc__label-text" dir="auto">
        {option.label}
      </span>
    </span>
  );
}

function AppIcons({ apps }: { apps: ReactNode[] | undefined }) {
  if (!apps?.length) return null;
  return (
    <span className="ui-dctc__apps" aria-hidden="true">
      {apps.map((app, at) => (
        <span className="ui-dctc__app" key={at}>
          {app}
        </span>
      ))}
    </span>
  );
}

export function DecisionTree({
  decisions,
  onChoose,
  allowOther = true,
  ref,
  title = "Decisions",
  className,
}: DecisionTreeProps) {
  const tipId = `${useId()}-tip`;
  const rootRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const treeRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const growRef = useRef<HTMLDivElement>(null);
  const mirrorRef = useRef<HTMLDivElement>(null);
  const nodeRefs = useRef(new Map<string, HTMLElement>());
  const flagRefs = useRef(new Map<number, HTMLElement>());
  const timers = useRef<number[]>([]);

  const later = (run: () => void, ms: number) => {
    timers.current.push(window.setTimeout(run, ms));
  };
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => window.clearTimeout(timer));
    // eslint-disable-next-line react/exhaustive-effect-dependencies -- clears every scheduled timer on unmount
  }, []);

  const [done, setDone] = useState<Record<string, boolean>>({});
  const [cursor, setCursor] = useState(0);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [hot, setHot] = useState<number | null>(null);
  const [tipHover, setTipHover] = useState<number | null>(null);
  const [tipKey, setTipKey] = useState<number | null>(null);
  const [pressed, setPressed] = useState<string | null>(null);
  const [otherOpen, setOtherOpen] = useState(false);
  const [other, setOther] = useState("");
  const [live, setLive] = useState("");
  const [narrow, setNarrow] = useState(false);
  const [paths, setPaths] = useState<PathGeo[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });

  const keyed = new Map<Decision, string>();
  const seen = new Map<string, number>();
  for (const decision of decisions) {
    const repeat = seen.get(decision.id) ?? 0;
    seen.set(decision.id, repeat + 1);
    keyed.set(decision, repeat ? `${decision.id}#${repeat}` : decision.id);
  }
  const keyOf = (decision: Decision) => keyed.get(decision) ?? decision.id;

  const pending = decisions.filter((decision) => !done[keyOf(decision)]);
  const shown = Math.min(cursor, pending.length - 1);
  const current = shown >= 0 ? pending[shown] : undefined;
  const currentKey = current ? keyOf(current) : "";
  const activePicked = picked && picked.id === currentKey ? picked : null;
  const awaiting =
    activePicked && activePicked.other === undefined && activePicked.j === undefined
      ? current?.options[activePicked.i]?.next
      : undefined;
  const decided = Object.keys(done).length;

  const notes = current ? decisionNotes(current) : [];
  const tipIndex = tipHover ?? tipKey;
  const noteVisible = tipIndex !== null && (!activePicked || Boolean(awaiting));
  const note = tipIndex === null || !noteVisible ? undefined : notes[tipIndex];

  const register = (key: string) => (element: HTMLElement | null) => {
    if (element) nodeRefs.current.set(key, element);
    else nodeRefs.current.delete(key);
  };

  function announce(message: string) {
    setLive(message);
  }

  function focusRoot() {
    requestAnimationFrame(() => rootRef.current?.focus({ preventScroll: true }));
  }

  function press(key: string) {
    setPressed(key);
    later(() => setPressed((at) => (at === key ? null : at)), PRESS_MS);
  }

  function settle(decision: Decision, ms: number) {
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
      setOther("");
      if (rootRef.current?.contains(document.activeElement)) focusRoot();
    }, ms + leave);
  }

  function choose(at: number) {
    if (!current) return;
    const decision = current;
    const key = keyOf(decision);
    if (awaiting && activePicked) {
      const option = awaiting.options[at];
      if (!option) return;
      const parent = decision.options[activePicked.i];
      if (!parent) return;
      press(`sopt:${activePicked.i}:${at}`);
      setHot(null);
      setTipKey(null);
      setPicked({ ...activePicked, j: at });
      announce(`${option.label} – picked. ${agentName(decision.agent)} goes ahead.`);
      void onChoose?.(decision, {
        index: activePicked.i,
        option: parent,
        followUp: { index: at, option },
      });
      settle(decision, RESOLVE_PICK_MS);
      return;
    }
    if (activePicked) return;
    if (allowOther && at === decision.options.length) {
      press("other");
      setOtherOpen(true);
      setHot(at);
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
    void onChoose?.(decision, { index: at, option });
    settle(decision, RESOLVE_PICK_MS);
  }

  function send() {
    const text = other.trim();
    if (!current || text.length === 0 || activePicked) return;
    const decision = current;
    const key = keyOf(decision);
    const agent = agentName(decision.agent);
    press("send");
    setPicked({ id: key, i: decision.options.length, other: text });
    announce(`Sent to the ${agent.toLowerCase()}: ${text}`);
    void (async () => {
      const result = await onChoose?.(decision, { other: text });
      later(() => {
        const answer = result || "Got it – I'll take it from here.";
        setPicked((at) => (at && at.id === key ? { ...at, answer } : at));
        announce(`${agent}: ${answer}`);
      }, ANSWER_MS);
      settle(decision, RESOLVE_OTHER_MS);
    })();
  }

  function navigate(delta: number) {
    if (pending.length < 2 || !current || activePicked) return;
    setCursor((shown + delta + pending.length) % pending.length);
    setHot(null);
    setTipHover(null);
    setTipKey(null);
    setOtherOpen(false);
    setOther("");
    setPressed(null);
  }

  function cycleTip() {
    if (notes.length === 0) return;
    setTipKey((at) => (at === null ? 0 : at + 1 >= notes.length ? null : at + 1));
  }

  function closeOther() {
    setOtherOpen(false);
    setHot(null);
    focusRoot();
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing || !current) return;
    const target = event.target;
    if (target instanceof HTMLElement && target.closest("textarea, input")) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const act = (run: () => void) => {
      event.preventDefault();
      run();
    };
    const digit = Number(event.key);
    const limit = awaiting
      ? awaiting.options.length
      : current.options.length + (allowOther ? 1 : 0);
    if (digit >= 1 && digit <= limit) return act(() => choose(digit - 1));
    const key = event.key.toLowerCase();
    if (key === "arrowright" || key === "j") return act(() => navigate(1));
    if (key === "arrowleft" || key === "k") return act(() => navigate(-1));
    if (key === "f") return act(cycleTip);
    if (key === "escape") {
      return act(() => (tipKey === null ? setOtherOpen(false) : setTipKey(null)));
    }
  }

  useImperativeHandle(ref, () => ({
    hover: (at) => {
      if (!activePicked || awaiting) setHot(at);
    },
    choose,
    setOther: (text) => {
      setOtherOpen(true);
      setOther(text);
    },
    send,
    next: () => navigate(1),
    previous: () => navigate(-1),
    peek: (at) => setTipKey(at),
  }));

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const update = () => setNarrow(root.clientWidth < NARROW_AT);
    update();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(update);
    observer.observe(root);
    return () => observer.disconnect();
    // eslint-disable-next-line react/exhaustive-effect-dependencies -- the narrow flag follows the measured width
  }, []);

  useLayoutEffect(() => {
    if (!otherOpen) return;
    inputRef.current?.focus({ preventScroll: true });
  }, [otherOpen]);

  useLayoutEffect(() => {
    if (!otherOpen) return;
    const grow = growRef.current;
    const mirror = mirrorRef.current;
    const input = inputRef.current;
    if (!grow || !mirror || !input) return;
    const height = Math.min(Math.max(mirror.offsetHeight, 52), 72);
    if (grow.style.height.length === 0) grow.style.height = "32px";
    const frame = requestAnimationFrame(() => {
      grow.style.height = `${height}px`;
    });
    const overflow = mirror.offsetHeight > 72;
    input.style.overflowY = overflow ? "auto" : "hidden";
    if (overflow) input.scrollTop = input.scrollHeight;
    return () => cancelAnimationFrame(frame);
  });

  useLayoutEffect(() => {
    const tip = tipRef.current;
    const body = bodyRef.current;
    const mark = tipIndex === null ? undefined : flagRefs.current.get(tipIndex);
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
  });

  useLayoutEffect(() => {
    const tree = treeRef.current;
    if (!tree || !current) return;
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
    const measure = () => {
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
      const root = box(nodeRefs.current.get("root"));
      if (!root) return;
      const count = current.options.length + (allowOther ? 1 : 0);
      for (let i = 0; i < count; i += 1) {
        const option = box(nodeRefs.current.get(`opt:${i}`));
        if (!option) continue;
        const target = i === current.options.length ? option.t + 18 : option.t + option.h / 2;
        map.push({
          id: `b${i}`,
          b: i,
          kind: "branch",
          d: narrow
            ? narrowWire(root.l + 18, root.b, option.l, option.t + Math.min(18, option.h / 2))
            : wideWire(root.r, root.t + root.h / 2, option.l, target),
        });
        const leaf =
          box(nodeRefs.current.get(`leaf:${i}`)) ?? box(nodeRefs.current.get(`subq:${i}`));
        if (leaf) {
          map.push({
            id: `l${i}`,
            b: i,
            kind: "leaf",
            d: narrow
              ? narrowWire(option.l + 16, option.b, leaf.l, leaf.t + Math.min(14, leaf.h / 2))
              : wideWire(option.r, option.t + option.h / 2, leaf.l, leaf.t + leaf.h / 2),
          });
        }
        const subQuestion = box(nodeRefs.current.get(`subq:${i}`));
        const subs = current.options[i]?.next?.options ?? [];
        if (subQuestion) {
          subs.forEach((_, j) => {
            const sub = box(nodeRefs.current.get(`sopt:${i}:${j}`));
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
      const out = nodeRefs.current.get("out");
      if (out && activePicked) {
        const subBox =
          activePicked.j === undefined
            ? null
            : box(nodeRefs.current.get(`sopt:${activePicked.i}:${activePicked.j}`));
        const source =
          subBox ??
          box(nodeRefs.current.get(`leaf:${activePicked.i}`)) ??
          box(nodeRefs.current.get(`opt:${activePicked.i}`));
        if (source) {
          if (activePicked.other !== undefined && !narrow) {
            out.style.left = `${source.r + 24}px`;
            out.style.maxWidth = `${Math.max(120, Math.min(280, tree.clientWidth - (source.r + 24)))}px`;
            out.style.top = `${source.t}px`;
            const outBox = box(out);
            if (outBox) {
              map.push({
                id: "o",
                b: activePicked.i,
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
                b: activePicked.i,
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
    measure();
    if (typeof ResizeObserver !== "function") return;
    const observer = new ResizeObserver(measure);
    observer.observe(tree);
    for (const node of nodeRefs.current.values()) observer.observe(node);
    return () => observer.disconnect();
  });

  const branchCount = current ? current.options.length : 0;
  const otherIndex = branchCount;
  const hintMax = Math.min(9, branchCount + (allowOther ? 1 : 0));
  const pagerSkip = Math.max(0, Math.min(shown - 3, pending.length - 8));
  const noteCursor = { n: 0 };

  function renderEffects(effects: DecisionText[], prefix: string) {
    return (
      <span className="ui-dctc__lines">
        {effects.map((effect, at) => {
          const parts =
            typeof effect === "string" ? [effect] : Array.isArray(effect) ? effect : [effect];
          return (
            <span className="ui-dctc__effect" dir="auto" key={`${prefix}-${at}`}>
              {parts.map((part, token) => {
                if (typeof part === "string") {
                  return <span key={token}>{part}</span>;
                }
                const index = noteCursor.n;
                noteCursor.n += 1;
                const active = tipIndex === index && noteVisible;
                return (
                  <mark
                    key={`${prefix}-${at}-${token}`}
                    ref={(element) => {
                      if (element) flagRefs.current.set(index, element);
                      else flagRefs.current.delete(index);
                    }}
                    className="ui-dctc__flag"
                    tabIndex={0}
                    data-on={active ? "" : undefined}
                    aria-label={`${part.text} – the agent is unsure`}
                    aria-describedby={active ? tipId : undefined}
                    onMouseEnter={() => setTipHover(index)}
                    onMouseLeave={() => setTipHover((value) => (value === index ? null : value))}
                    onFocus={() => setTipKey(index)}
                    onBlur={() => setTipKey((value) => (value === index ? null : value))}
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

  function dimRow(at: number): boolean {
    return activePicked ? activePicked.i !== at : hot !== null && hot !== at;
  }

  function hotRow(at: number): boolean {
    return activePicked ? activePicked.i === at : hot === at;
  }

  function liveRow(at: number): boolean {
    return Boolean(activePicked && activePicked.i === at && activePicked.other === undefined);
  }

  function hotSub(at: number, sub: number): boolean {
    if (!liveRow(at) || !activePicked) return false;
    return activePicked.j === undefined ? hot === sub : activePicked.j === sub;
  }

  function softSub(at: number, sub: number): boolean {
    if (!liveRow(at) || !activePicked) return false;
    return activePicked.j === undefined ? hot !== null && hot !== sub : activePicked.j !== sub;
  }

  function renderTree(decision: Decision) {
    const options = decision.options;
    const active = activePicked && activePicked.id === currentKey ? activePicked : null;
    const isFinal = Boolean(active) && !awaiting;
    return (
      <div
        ref={treeRef}
        className="ui-dctc__tree"
        data-picked={active ? "" : undefined}
        data-final={isFinal ? "" : undefined}
        data-leaving={active?.leaving ? "" : undefined}
      >
        <svg className="ui-dctc__links" width={size.w} height={size.h} aria-hidden="true">
          {paths.map((path) => {
            const option = options[path.b];
            const sub = path.s === undefined ? undefined : option?.next?.options[path.s];
            const pick = path.s === undefined ? option?.pick : option?.pick && sub?.pick;
            const hotLink = path.s === undefined ? hotRow(path.b) : hotSub(path.b, path.s);
            const softLink = path.s !== undefined && softSub(path.b, path.s);
            return (
              <path
                key={path.id}
                pathLength={1}
                d={path.d}
                className="ui-dctc__link"
                data-kind={path.kind}
                data-pick={pick ? "" : undefined}
                data-hot={hotLink ? "" : undefined}
                data-dim={dimRow(path.b) ? "" : undefined}
                data-soft={softLink ? "" : undefined}
                data-live={path.s !== undefined && liveRow(path.b) ? "" : undefined}
                style={withVars({ "--i": path.b, "--j": path.s ?? 0 })}
              ></path>
            );
          })}
        </svg>

        <div ref={register("root")} className="ui-dctc__root">
          {decision.risk === "high" || decision.risk === "medium" ? (
            <span className="ui-dctc__risk" data-risk={decision.risk}>
              {RISK_LABEL[decision.risk]}
            </span>
          ) : null}
          <div className="ui-dctc__who">
            <span className="ui-dctc__avatar" aria-hidden="true">
              {decision.icon ?? initial(decision.agent)}
            </span>
            <span className="ui-dctc__meta">
              <span className="ui-dctc__agent" dir="auto" title={decision.agent}>
                {decision.agent}
              </span>
              {decision.model ? (
                <span className="ui-dctc__model" title={decision.model}>
                  {decision.model}
                </span>
              ) : null}
            </span>
          </div>
          <h3 className="ui-dctc__q" dir="auto">
            {decision.question}
          </h3>
          {decision.context ? (
            <p className="ui-dctc__context" dir="auto">
              {decision.context}
            </p>
          ) : null}
        </div>

        <div className="ui-dctc__branches" role="group" aria-label={GROUP_LABEL}>
          {options.map((option, at) => {
            const sub = option.next;
            return (
              <div
                key={option.label}
                className="ui-dctc__row"
                style={withVars({ "--i": at })}
                data-dim={dimRow(at) ? "" : undefined}
                onMouseEnter={() => {
                  if (!active) setHot(at);
                }}
                onMouseLeave={() => {
                  if (!active && !otherOpen) setHot(null);
                }}
              >
                <Button
                  unstyled
                  ref={register(`opt:${at}`)}
                  type="button"
                  className="ui-dctc__opt"
                  data-pick={option.pick ? "" : undefined}
                  data-hot={hotRow(at) ? "" : undefined}
                  data-pressed={pressed === `opt:${at}` ? "" : undefined}
                  disabled={Boolean(active)}
                  aria-keyshortcuts={at < 9 ? String(at + 1) : undefined}
                  aria-label={`${option.label}${option.pick ? " – the agent's pick" : ""}`}
                  onClick={() => choose(at)}
                >
                  <kbd className="ui-dctc__kbd" data-off={at > 8 ? "" : undefined}>
                    {at + 1}
                  </kbd>
                  <Label option={option} />
                  {option.pick ? <span className="ui-dctc__pick">Agent's pick</span> : null}
                </Button>

                {sub ? (
                  <div
                    className="ui-dctc__sub"
                    data-live={liveRow(at) ? "" : undefined}
                    data-asking={liveRow(at) && awaiting ? "" : undefined}
                  >
                    <div ref={register(`subq:${at}`)} className="ui-dctc__subq" dir="auto">
                      {sub.question}
                      <span className="ui-dctc__more">{sub.options.length} options</span>
                    </div>
                    <div className="ui-dctc__subopts" role="group" aria-label={sub.question}>
                      {sub.options.map((subOption, subAt) => {
                        const enabled = liveRow(at) && Boolean(awaiting);
                        return (
                          <Button
                            unstyled
                            key={subOption.label}
                            ref={register(`sopt:${at}:${subAt}`)}
                            type="button"
                            className="ui-dctc__sopt"
                            data-pick={option.pick && subOption.pick ? "" : undefined}
                            data-hot={hotSub(at, subAt) ? "" : undefined}
                            data-soft={softSub(at, subAt) ? "" : undefined}
                            data-pressed={pressed === `sopt:${at}:${subAt}` ? "" : undefined}
                            style={withVars({ "--j": subAt })}
                            disabled={!enabled}
                            tabIndex={enabled ? undefined : -1}
                            aria-keyshortcuts={enabled ? String(subAt + 1) : undefined}
                            aria-label={`${subOption.label}${option.pick && subOption.pick ? " – the agent's pick" : ""}`}
                            onMouseEnter={() => {
                              if (enabled) setHot(subAt);
                            }}
                            onMouseLeave={() => {
                              if (enabled) setHot(null);
                            }}
                            onClick={() => choose(subAt)}
                          >
                            <span className="ui-dctc__sopt-top">
                              {enabled ? <kbd className="ui-dctc__kbd">{subAt + 1}</kbd> : null}
                              <Label option={subOption} />
                              {option.pick && subOption.pick ? (
                                <span className="ui-dctc__pick">Agent's pick</span>
                              ) : null}
                            </span>
                            {subOption.effects?.length || subOption.apps?.length ? (
                              <span className="ui-dctc__sopt-effects">
                                {subOption.effects?.length
                                  ? renderEffects(subOption.effects, `${currentKey}-${at}-${subAt}`)
                                  : null}
                                <AppIcons apps={subOption.apps} />
                              </span>
                            ) : null}
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                ) : option.effects?.length || option.apps?.length ? (
                  <div ref={register(`leaf:${at}`)} className="ui-dctc__leaf">
                    {option.effects?.length
                      ? renderEffects(option.effects, `${currentKey}-${at}`)
                      : null}
                    <AppIcons apps={option.apps} />
                  </div>
                ) : null}
              </div>
            );
          })}

          {allowOther ? (
            <div
              key="other"
              className="ui-dctc__row"
              style={withVars({ "--i": otherIndex })}
              data-dim={dimRow(otherIndex) ? "" : undefined}
              onMouseEnter={() => {
                if (!active) setHot(otherIndex);
              }}
              onMouseLeave={() => {
                if (!active && !otherOpen) setHot(null);
              }}
            >
              <div
                ref={register(`opt:${otherIndex}`)}
                className="ui-dctc__opt"
                data-other=""
                data-open={otherOpen || active?.other !== undefined ? "" : undefined}
                data-hot={hotRow(otherIndex) ? "" : undefined}
              >
                {active?.other !== undefined ? (
                  <span className="ui-dctc__said" dir="auto">
                    {active.other}
                  </span>
                ) : otherOpen ? (
                  <div ref={growRef} className="ui-dctc__grow">
                    <span ref={mirrorRef} className="ui-dctc__mirror" aria-hidden="true">
                      {other || "Tell the agent what to do instead…"}
                      {"\u200b"}
                    </span>
                    <Textarea
                      unstyled
                      render={(partProps) => <textarea {...partProps} ref={inputRef} />}
                      className="ui-dctc__input"
                      value={other}
                      rows={2}
                      placeholder="Tell the agent what to do instead…"
                      aria-label={`Your own instruction for the ${agentName(decision.agent).toLowerCase()} – Enter sends, Shift+Enter for a new line`}
                      onChange={(event) => setOther(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Escape") {
                          event.stopPropagation();
                          closeOther();
                          return;
                        }
                        if (
                          event.key === "Enter" &&
                          !event.shiftKey &&
                          !event.nativeEvent.isComposing
                        ) {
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
                    className="ui-dctc__other"
                    data-pressed={pressed === "other" ? "" : undefined}
                    disabled={Boolean(active)}
                    aria-keyshortcuts={otherIndex < 9 ? String(otherIndex + 1) : undefined}
                    onClick={() => choose(otherIndex)}
                  >
                    <kbd className="ui-dctc__kbd" data-off={otherIndex > 8 ? "" : undefined}>
                      {otherIndex + 1}
                    </kbd>
                    <span className="ui-dctc__label">Other…</span>
                  </Button>
                )}
              </div>
            </div>
          ) : null}
        </div>

        {isFinal && active ? (
          <div
            ref={register("out")}
            className="ui-dctc__out"
            data-kind={active.other === undefined ? "approved" : "replied"}
          >
            {active.other === undefined ? (
              <span className="ui-dctc__out-head">
                <Check />
                Approved <span className="ui-dctc__running">· running</span>
              </span>
            ) : (
              <>
                <span className="ui-dctc__out-head">
                  <Check />
                  Sent to the {agentName(decision.agent).toLowerCase()}
                </span>
                {active.answer ? (
                  <span className="ui-dctc__answer">{active.answer}</span>
                ) : (
                  <span className="ui-dctc__typing" aria-label={`${decision.agent} is typing`}>
                    <span></span>
                    <span></span>
                    <span></span>
                  </span>
                )}
              </>
            )}
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div
      ref={rootRef}
      className={cn("ui-dctc", className)}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      onMouseDown={(event) => {
        const target = event.target;
        if (target instanceof HTMLElement && target.closest("button, a, input, textarea, mark")) {
          return;
        }
        focusRoot();
      }}
    >
      <header className="ui-dctc__head">
        <span className="ui-dctc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <circle cx="3.5" cy="8" r="2" stroke="currentColor" strokeWidth="1.4"></circle>
            <circle cx="12.5" cy="3.5" r="2" stroke="currentColor" strokeWidth="1.4"></circle>
            <circle cx="12.5" cy="12.5" r="2" stroke="currentColor" strokeWidth="1.4"></circle>
            <path
              d="M5.5 8H7.5C8.3 8 8.5 7.6 8.5 6.8V5C8.5 4 9 3.5 10 3.5H10.5M8.5 8.2V11C8.5 12 9 12.5 10 12.5H10.5"
              stroke="currentColor"
              strokeLinecap="round"
              strokeWidth="1.4"
            ></path>
          </svg>
        </span>
        <span className="ui-dctc__heading" title={title}>
          {title}
        </span>
        <span className="ui-dctc__count">
          {pending.length
            ? `${NUMBER.format(pending.length)} waiting for you`
            : `${NUMBER.format(decided)} of ${NUMBER.format(decisions.length)} decided`}
        </span>
        {current && pending.length > 1 ? (
          <span
            className="ui-dctc__pager"
            aria-label={`Decision ${NUMBER.format(shown + 1)} of ${NUMBER.format(pending.length)}`}
          >
            <span className="ui-dctc__dots" aria-hidden="true">
              {pending.slice(pagerSkip, pagerSkip + 8).map((decision, at) => (
                <span key={keyOf(decision)} data-on={pagerSkip + at === shown ? "" : undefined} />
              ))}
            </span>
            <span className="ui-dctc__of">
              {NUMBER.format(shown + 1)} of {NUMBER.format(pending.length)}
            </span>
          </span>
        ) : null}
      </header>

      <div className="ui-dctc__body" ref={bodyRef} data-narrow={narrow ? "" : undefined}>
        {current ? (
          renderTree(current)
        ) : (
          <div className="ui-dctc__empty">
            <span className="ui-dctc__empty-mark">
              <EmptyMark />
            </span>
            <b>All decided</b>
            <span>New decisions from your agents show up here.</span>
          </div>
        )}

        {note ? (
          <div ref={tipRef} id={tipId} role="tooltip" className="ui-dctc__tip" key={tipIndex}>
            <span className="ui-dctc__tip-head">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" aria-hidden="true">
                <path
                  d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                ></path>
                <path
                  d="M12 9V13"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                ></path>
                <path
                  d="M12 16.8V17"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.4"
                ></path>
              </svg>
              Agent's note
            </span>
            <p>{note.note}</p>
            {note.source ? <span className="ui-dctc__tip-source">{note.source}</span> : null}
          </div>
        ) : null}

        {current && awaiting ? (
          <p className="ui-dctc__hint" aria-hidden="true" key="then">
            Then <kbd className="ui-dctc__kbd">1</kbd>–
            <kbd className="ui-dctc__kbd">{Math.min(9, awaiting.options.length)}</kbd>
          </p>
        ) : null}

        {current && !activePicked ? (
          <p className="ui-dctc__hint" aria-hidden="true">
            Pick a branch <kbd className="ui-dctc__kbd">1</kbd>–
            <kbd className="ui-dctc__kbd">{hintMax}</kbd>
            {pending.length > 1 ? (
              <>
                <span>·</span> next <kbd className="ui-dctc__kbd">→</kbd>
              </>
            ) : null}
          </p>
        ) : null}
      </div>

      <div className="ui-dctc__sr" aria-live="polite" aria-atomic="true">
        {live}
      </div>
    </div>
  );
}
