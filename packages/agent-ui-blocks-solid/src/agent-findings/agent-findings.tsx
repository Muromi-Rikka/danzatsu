/* oxlint-disable oxc/no-map-spread */

import { For, Show, createMemo, createSignal, createUniqueId, onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-findings/agent-findings.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type FindingStatus = "running" | "done" | "failed" | "waiting";
export type FindingSeverity = "critical" | "warning" | "note";

export interface FindingAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: JSX.Element;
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

function Mark(props: { severity: FindingSeverity }): JSX.Element {
  const opacity = (index: number): number => MARK_FILL[props.severity][index] ?? 0;
  return (
    <svg
      class="ui-afc__mark"
      data-severity={props.severity}
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="4.5" height="4.5" rx="1" fill="currentColor" opacity={opacity(0)} />
      <rect
        x="5.5"
        y="0"
        width="4.5"
        height="4.5"
        rx="1"
        fill="currentColor"
        opacity={opacity(1)}
      />
      <rect
        x="0"
        y="5.5"
        width="4.5"
        height="4.5"
        rx="1"
        fill="currentColor"
        opacity={opacity(2)}
      />
      <rect
        x="5.5"
        y="5.5"
        width="4.5"
        height="4.5"
        rx="1"
        fill="currentColor"
        opacity={opacity(3)}
      />
    </svg>
  );
}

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

function Avatar(props: { avatar?: JSX.Element; name: string }): JSX.Element {
  const [failed, setFailed] = createSignal(false);
  const show = (): boolean =>
    props.avatar !== undefined && props.avatar !== null && props.avatar !== false && !failed();
  let avatarEl: HTMLSpanElement | undefined;
  onSettled(() => {
    const element = avatarEl;
    if (!element) return undefined;
    const listener = (): void => {
      setFailed(() => true);
    };
    element.addEventListener("error", listener, true);
    return () => element.removeEventListener("error", listener, true);
  });
  return (
    <span
      class="ui-afc__avatar"
      data-logo={show() ? "" : undefined}
      ref={(element) => {
        avatarEl = element;
      }}
    >
      {show() ? props.avatar : initialsOf(props.name)}
    </span>
  );
}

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
  avatar?: JSX.Element;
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

export function AgentFindings(props: AgentFindingsProps): JSX.Element {
  const titleId = createUniqueId();
  const [only, setOnly] = createSignal<string | null>(null);
  const clock = useNow(
    () => props.now === undefined,
    () => props.now,
    5_000,
  );

  const listed = createMemo<Agent[]>(() => agentsOf(props.agents));
  const found = createMemo<Entry[]>(() => entriesOf(props.findings));
  const shownRows = (): number =>
    typeof props.rows === "number" && Number.isFinite(props.rows) && props.rows >= 1
      ? Math.floor(props.rows)
      : 4;

  const agentById = createMemo<Map<string, Agent>>(
    () => new Map(listed().map((agent) => [agent.id, agent])),
  );

  const scored = createMemo<Entry[]>(() =>
    found()
      .map((item) => ({ ...item, at: Number.isFinite(item.at) ? item.at : -Infinity }))
      .toSorted((left, right) => (right.at > left.at ? 1 : right.at < left.at ? -1 : 0)),
  );

  const filtered = (): Entry[] =>
    only() === null ? scored() : scored().filter((item) => item.agentId === only());
  const feed = (): Entry[] => filtered().slice(0, shownRows() + 1);

  const doneChecks = (): number => listed().reduce((sum, agent) => sum + agent.done, 0);
  const totalChecks = (): number => listed().reduce((sum, agent) => sum + agent.total, 0);
  const critical = (): number => found().filter((item) => item.severity === "critical").length;
  const warnings = (): number => found().filter((item) => item.severity === "warning").length;

  const foundByAgent = createMemo<Map<string, { crit: number; warn: number }>>(() => {
    const map = new Map<string, { crit: number; warn: number }>();
    for (const item of found()) {
      if (item.severity === "note") continue;
      const counts = map.get(item.agentId) ?? { crit: 0, warn: 0 };
      if (item.severity === "critical") counts.crit += 1;
      else counts.warn += 1;
      map.set(item.agentId, counts);
    }
    return map;
  });

  const countChars = (): number =>
    listed().reduce(
      (widest, agent) =>
        Math.max(widest, `${formatCount(agent.done)}/${formatCount(agent.total)}`.length),
      1,
    );
  const foundChars = (): number =>
    Math.max(
      1,
      ...listed().map((agent) => {
        const counts = foundByAgent().get(agent.id) ?? { crit: 0, warn: 0 };
        return Math.max(String(counts.crit).length, String(counts.warn).length);
      }),
    );

  const filteredAgent = (): Agent | null =>
    only() === null ? null : (agentById().get(only()!) ?? null);

  return (
    <div
      class={cn("ui-afc", props.className)}
      style={withVars({
        "--ui-afc-rows": shownRows(),
        "--ui-afc-count-w": `${countChars()}ch`,
        "--ui-afc-found-w": `calc(${FOUND_BASE}px + ${foundChars() * 2}ch)`,
      })}
      role="group"
      aria-labelledby={titleId}
    >
      <div class="ui-afc__card">
        <header class="ui-afc__bar">
          <span class="ui-afc__spark">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
                fill="currentColor"
              />
              <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
            </svg>
          </span>
          <span
            class="ui-afc__title"
            id={titleId}
            title={props.title === undefined ? "Verification" : props.title}
          >
            {props.title === undefined ? "Verification" : props.title}
          </span>
          <span class="ui-afc__progress">
            {totalChecks() > 0
              ? `${formatCount(doneChecks())} of ${formatCount(totalChecks())} ${
                  totalChecks() === 1 ? "check" : "checks"
                }`
              : ""}
          </span>
          <span
            class="ui-afc__totals"
            aria-label={`${formatCount(critical())} critical, ${formatCount(warnings())} ${
              warnings() === 1 ? "warning" : "warnings"
            }`}
          >
            <span data-severity="critical" data-zero={critical() === 0 ? "true" : undefined}>
              <b>{formatCount(critical())}</b>
              critical
            </span>
            <span data-severity="warning" data-zero={warnings() === 0 ? "true" : undefined}>
              <b>{formatCount(warnings())}</b>
              {` ${warnings() === 1 ? "warning" : "warnings"}`}
            </span>
          </span>
        </header>

        <ul class="ui-afc__agents" aria-label="Agents">
          <Show when={listed().length === 0}>
            <li class="ui-afc__none">No agents yet</li>
          </Show>
          <For each={listed()} keyed={(agent) => agent.key}>
            {(agent) => {
              const status = (): FindingStatus =>
                agent().status
                  ? agent().status!
                  : agent().done >= agent().total
                    ? "done"
                    : "running";
              const share = (): number =>
                agent().total > 0 ? Math.min(100, (agent().done / agent().total) * 100) : 0;
              const pressed = (): boolean => only() === agent().id;
              const dim = (): boolean => only() !== undefined && only() !== null && !pressed();
              const counts = (): { crit: number; warn: number } =>
                foundByAgent().get(agent().id) ?? { crit: 0, warn: 0 };
              const label = (): string =>
                agent().model ? `${agent().name} · ${agent().model}` : agent().name;
              const step = (): string | undefined =>
                status() === "done"
                  ? "All checks done"
                  : status() === "failed"
                    ? "Stopped"
                    : agent().step;
              return (
                <li>
                  <Button
                    unstyled
                    type="button"
                    class="ui-afc__agent"
                    data-status={status()}
                    aria-pressed={pressed() ? "true" : "false"}
                    data-dim={dim() ? "" : undefined}
                    title={label()}
                    onClick={() => setOnly(() => (pressed() ? null : agent().id))}
                  >
                    <Avatar avatar={agent().avatar} name={agent().name} />
                    <span class="ui-afc__who">
                      <span class="ui-afc__name" dir="auto">
                        {agent().name}
                      </span>
                      <Show
                        when={step()}
                        keyed
                        fallback={<span class="ui-afc__step" dir="auto" title="" />}
                      >
                        {(text) => (
                          <span class="ui-afc__step" dir="auto" title={text}>
                            {text}
                          </span>
                        )}
                      </Show>
                    </span>
                    <span class="ui-afc__track" aria-hidden="true">
                      <span class="ui-afc__fill" style={{ width: `${share()}%` }} />
                    </span>
                    <span class="ui-afc__count">
                      {formatCount(agent().done)}/{formatCount(agent().total)}
                    </span>
                    <span
                      class="ui-afc__found"
                      aria-label={`${formatCount(counts().crit)} critical, ${formatCount(
                        counts().warn,
                      )} ${counts().warn === 1 ? "warning" : "warnings"}`}
                    >
                      <span
                        data-severity="critical"
                        data-zero={counts().crit === 0 ? "true" : undefined}
                      >
                        <Mark severity="critical" />
                        <b>{counts().crit > 999 ? "999+" : formatCount(counts().crit)}</b>
                      </span>
                      <span
                        data-severity="warning"
                        data-zero={counts().warn === 0 ? "true" : undefined}
                      >
                        <Mark severity="warning" />
                        <b>{counts().warn > 999 ? "999+" : formatCount(counts().warn)}</b>
                      </span>
                    </span>
                  </Button>
                </li>
              );
            }}
          </For>
        </ul>

        <div class="ui-afc__feed-head">
          <span class="ui-afc__label">Latest findings</span>
          <Show when={filteredAgent()}>
            {(agent) => (
              <Button
                unstyled
                type="button"
                class="ui-afc__chip"
                aria-label={`Show all agents (now only ${agent().name})`}
                title={agent().name}
                onClick={() => setOnly(() => null)}
              >
                <span class="ui-afc__chip-name">{agent().name}</span>
                <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                  <path
                    d="M2.5 2.5l5 5M7.5 2.5l-5 5"
                    stroke="currentColor"
                    stroke-width="1.4"
                    stroke-linecap="round"
                  />
                </svg>
              </Button>
            )}
          </Show>
        </div>

        <ol
          class="ui-afc__feed"
          aria-live="polite"
          style={withVars({
            "--ui-afc-shown": Math.max(1, Math.min(feed().length, shownRows())),
          })}
        >
          <Show when={feed().length === 0}>
            <li class="ui-afc__empty">Nothing found yet</li>
          </Show>
          <For each={feed()} keyed={(item) => item.key}>
            {(item, index) => {
              const agent = (): Agent | undefined => agentById().get(item().agentId);
              const out = (): boolean => index() >= shownRows();
              return (
                <li
                  class="ui-afc__slot"
                  data-out={out() ? "" : undefined}
                  aria-hidden={out() ? "true" : undefined}
                  style={{ transform: `translateY(${index() * ROW}px)` }}
                >
                  <Button
                    unstyled
                    type="button"
                    class="ui-afc__finding"
                    tabindex={out() ? -1 : 0}
                    onClick={() => props.onOpen?.(item().src)}
                  >
                    <span class="ui-afc__in">
                      <Mark severity={item().severity} />
                      <span class="ui-afc__sr">{`${WORD[item().severity]}: `}</span>
                      <span class="ui-afc__ftitle" dir="auto" title={item().title}>
                        {item().title}
                      </span>
                      <span
                        class="ui-afc__meta"
                        title={
                          [agent()?.name, item().location].filter(Boolean).join(" · ") || undefined
                        }
                      >
                        <Show when={agent()}>
                          {(who) => <span class="ui-afc__who-name">{who().name}</span>}
                        </Show>
                        <Show when={agent() && item().location}>
                          <span class="ui-afc__dot">·</span>
                        </Show>
                        <Show when={item().location}>
                          {(location) => <code>{location()}</code>}
                        </Show>
                      </span>
                      <span class="ui-afc__time">{atLabel(item().at, clock())}</span>
                    </span>
                  </Button>
                </li>
              );
            }}
          </For>
        </ol>
      </div>
    </div>
  );
}
