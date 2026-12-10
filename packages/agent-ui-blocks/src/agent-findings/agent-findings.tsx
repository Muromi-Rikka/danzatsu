"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { useNow } from "../lib/now";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-findings/agent-findings.css";
import { Button } from "@danzatsu/agent-ui/button";

export type FindingStatus = "running" | "done" | "failed" | "waiting";
export type FindingSeverity = "critical" | "warning" | "note";

export interface FindingAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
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

function Mark({ severity }: { severity: FindingSeverity }) {
  const [a, b, c, d] = MARK_FILL[severity];
  return (
    <svg
      className="ui-afc__mark"
      data-severity={severity}
      width="10"
      height="10"
      viewBox="0 0 10 10"
      aria-hidden="true"
    >
      <rect x="0" y="0" width="4.5" height="4.5" rx="1" fill="currentColor" opacity={a} />
      <rect x="5.5" y="0" width="4.5" height="4.5" rx="1" fill="currentColor" opacity={b} />
      <rect x="0" y="5.5" width="4.5" height="4.5" rx="1" fill="currentColor" opacity={c} />
      <rect x="5.5" y="5.5" width="4.5" height="4.5" rx="1" fill="currentColor" opacity={d} />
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

function Avatar({ avatar, name }: { avatar?: ReactNode; name: string }) {
  const [failed, setFailed] = useState(false);
  const show = avatar !== undefined && avatar !== null && avatar !== false && !failed;
  return (
    <span
      className="ui-afc__avatar"
      data-logo={show ? "" : undefined}
      onErrorCapture={() => setFailed(true)}
    >
      {show ? avatar : initialsOf(name)}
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
  avatar?: ReactNode;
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

export function AgentFindings({
  agents,
  findings,
  title = "Verification",
  rows = 4,
  now,
  onOpen,
  className,
}: AgentFindingsProps) {
  const titleId = useId();
  const [only, setOnly] = useState<string | null>(null);
  const clock = useNow(now === undefined, now, 5_000);

  const listed = agentsOf(agents);
  const found = entriesOf(findings);
  const shownRows =
    typeof rows === "number" && Number.isFinite(rows) && rows >= 1 ? Math.floor(rows) : 4;

  const agentById = new Map(listed.map((agent) => [agent.id, agent]));

  const scored = useMemo(
    () =>
      found
        .map((item) => ({ ...item, at: Number.isFinite(item.at) ? item.at : -Infinity }))
        .toSorted((left, right) => (right.at > left.at ? 1 : right.at < left.at ? -1 : 0)),
    [found],
  );

  const filtered = only === null ? scored : scored.filter((item) => item.agentId === only);
  const feed = filtered.slice(0, shownRows + 1);

  const doneChecks = listed.reduce((sum, agent) => sum + agent.done, 0);
  const totalChecks = listed.reduce((sum, agent) => sum + agent.total, 0);
  const critical = found.filter((item) => item.severity === "critical").length;
  const warnings = found.filter((item) => item.severity === "warning").length;
  const foundByAgent = new Map<string, { crit: number; warn: number }>();
  for (const item of found) {
    if (item.severity === "note") continue;
    const counts = foundByAgent.get(item.agentId) ?? { crit: 0, warn: 0 };
    if (item.severity === "critical") counts.crit += 1;
    else counts.warn += 1;
    foundByAgent.set(item.agentId, counts);
  }

  const countChars = listed.reduce(
    (widest, agent) =>
      Math.max(widest, `${formatCount(agent.done)}/${formatCount(agent.total)}`.length),
    1,
  );
  const foundChars = Math.max(
    1,
    ...listed.map((agent) => {
      const counts = foundByAgent.get(agent.id) ?? { crit: 0, warn: 0 };
      return Math.max(String(counts.crit).length, String(counts.warn).length);
    }),
  );

  const rootStyle = withVars({
    "--ui-afc-rows": shownRows,
    "--ui-afc-count-w": `${countChars}ch`,
    "--ui-afc-found-w": `calc(${FOUND_BASE}px + ${foundChars * 2}ch)`,
  });

  const filteredAgent = only === null ? null : (agentById.get(only) ?? null);

  return (
    <div
      className={cn("ui-afc", className)}
      style={rootStyle}
      role="group"
      aria-labelledby={titleId}
    >
      <div className="ui-afc__card">
        <header className="ui-afc__bar">
          <span className="ui-afc__spark">
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path
                d="M7 1.2c.4 2.9 1.9 4.4 4.8 4.8-2.9.4-4.4 1.9-4.8 4.8C6.6 7.9 5.1 6.4 2.2 6 5.1 5.6 6.6 4.1 7 1.2Z"
                fill="currentColor"
              />
              <circle cx="11.6" cy="11.4" r="1.1" fill="currentColor" opacity="0.55" />
            </svg>
          </span>
          <span className="ui-afc__title" id={titleId} title={title}>
            {title}
          </span>
          <span className="ui-afc__progress">
            {totalChecks > 0
              ? `${formatCount(doneChecks)} of ${formatCount(totalChecks)} ${
                  totalChecks === 1 ? "check" : "checks"
                }`
              : ""}
          </span>
          <span
            className="ui-afc__totals"
            aria-label={`${formatCount(critical)} critical, ${formatCount(warnings)} ${
              warnings === 1 ? "warning" : "warnings"
            }`}
          >
            <span data-severity="critical" data-zero={critical === 0 ? "true" : undefined}>
              <b>{formatCount(critical)}</b>
              critical
            </span>
            <span data-severity="warning" data-zero={warnings === 0 ? "true" : undefined}>
              <b>{formatCount(warnings)}</b>
              {` ${warnings === 1 ? "warning" : "warnings"}`}
            </span>
          </span>
        </header>

        <ul className="ui-afc__agents" aria-label="Agents">
          {listed.length === 0 ? <li className="ui-afc__none">No agents yet</li> : null}
          {listed.map((agent) => {
            const status: FindingStatus = agent.status
              ? agent.status
              : agent.done >= agent.total
                ? "done"
                : "running";
            const share = agent.total > 0 ? Math.min(100, (agent.done / agent.total) * 100) : 0;
            const pressed = only === agent.id;
            const dim = only !== undefined && only !== null && !pressed;
            const counts = foundByAgent.get(agent.id) ?? { crit: 0, warn: 0 };
            const label = agent.model ? `${agent.name} · ${agent.model}` : agent.name;
            const step =
              status === "done" ? "All checks done" : status === "failed" ? "Stopped" : agent.step;
            return (
              <li key={agent.key}>
                <Button
                  unstyled
                  type="button"
                  className="ui-afc__agent"
                  data-status={status}
                  aria-pressed={pressed}
                  data-dim={dim ? "" : undefined}
                  title={label}
                  onClick={() => setOnly(pressed ? null : agent.id)}
                >
                  <Avatar avatar={agent.avatar} name={agent.name} />
                  <span className="ui-afc__who">
                    <span className="ui-afc__name" dir="auto">
                      {agent.name}
                    </span>
                    <span className="ui-afc__step" dir="auto" title={step ?? ""} key={step ?? ""}>
                      {step}
                    </span>
                  </span>
                  <span className="ui-afc__track" aria-hidden="true">
                    <span className="ui-afc__fill" style={{ width: `${share}%` }} />
                  </span>
                  <span className="ui-afc__count">
                    {formatCount(agent.done)}/{formatCount(agent.total)}
                  </span>
                  <span
                    className="ui-afc__found"
                    aria-label={`${formatCount(counts.crit)} critical, ${formatCount(counts.warn)} ${
                      counts.warn === 1 ? "warning" : "warnings"
                    }`}
                  >
                    <span
                      data-severity="critical"
                      data-zero={counts.crit === 0 ? "true" : undefined}
                    >
                      <Mark severity="critical" />
                      <b>{counts.crit > 999 ? "999+" : formatCount(counts.crit)}</b>
                    </span>
                    <span
                      data-severity="warning"
                      data-zero={counts.warn === 0 ? "true" : undefined}
                    >
                      <Mark severity="warning" />
                      <b>{counts.warn > 999 ? "999+" : formatCount(counts.warn)}</b>
                    </span>
                  </span>
                </Button>
              </li>
            );
          })}
        </ul>

        <div className="ui-afc__feed-head">
          <span className="ui-afc__label">Latest findings</span>
          {filteredAgent ? (
            <Button
              unstyled
              type="button"
              className="ui-afc__chip"
              aria-label={`Show all agents (now only ${filteredAgent.name})`}
              title={filteredAgent.name}
              onClick={() => setOnly(null)}
            >
              <span className="ui-afc__chip-name">{filteredAgent.name}</span>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <path
                  d="M2.5 2.5l5 5M7.5 2.5l-5 5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>
            </Button>
          ) : null}
        </div>

        <ol
          className="ui-afc__feed"
          aria-live="polite"
          style={withVars({ "--ui-afc-shown": Math.max(1, Math.min(feed.length, shownRows)) })}
        >
          {feed.length === 0 ? <li className="ui-afc__empty">Nothing found yet</li> : null}
          {feed.map((item, index) => {
            const agent = agentById.get(item.agentId);
            const out = index >= shownRows;
            return (
              <li
                key={item.key}
                className="ui-afc__slot"
                data-out={out ? "" : undefined}
                aria-hidden={out ? "true" : undefined}
                style={{ transform: `translateY(${index * ROW}px)` }}
              >
                <Button
                  unstyled
                  type="button"
                  className="ui-afc__finding"
                  tabIndex={out ? -1 : 0}
                  onClick={() => onOpen?.(item.src)}
                >
                  <span className="ui-afc__in">
                    <Mark severity={item.severity} />
                    <span className="ui-afc__sr">{WORD[item.severity]}: </span>
                    <span className="ui-afc__ftitle" dir="auto" title={item.title}>
                      {item.title}
                    </span>
                    <span
                      className="ui-afc__meta"
                      title={[agent?.name, item.location].filter(Boolean).join(" · ") || undefined}
                    >
                      {agent ? <span className="ui-afc__who-name">{agent.name}</span> : null}
                      {agent && item.location ? <span className="ui-afc__dot">·</span> : null}
                      {item.location ? <code>{item.location}</code> : null}
                    </span>
                    <span className="ui-afc__time">{atLabel(item.at, clock)}</span>
                  </span>
                </Button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
