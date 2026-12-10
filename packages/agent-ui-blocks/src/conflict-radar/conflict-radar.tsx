"use client";

/* Conflicts and settled files are pressable rows with a pressed state: table semantics and a
 * toggle on one element, as one element. */
/* eslint-disable jsx-a11y/no-interactive-element-to-noninteractive-role, jsx-a11y/role-supports-aria-props */

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/conflict-radar/conflict-radar.css";
import { Button } from "@danzatsu/agent-ui/button";

export interface WatchAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: ReactNode;
  status?: "running" | "done";
}

export interface WatchEdit {
  agentId: string;
  lines: [number, number];
  summary?: string;
  active?: boolean;
}

export interface WatchFile {
  path: string;
  edits: WatchEdit[];
}

export interface ConflictRadarProps {
  agents: WatchAgent[];
  files: WatchFile[];
  title?: string;
  resolved?: Record<string, string>;
  onResolve?: (path: string, agentId: string) => void;
  onMerge?: () => void;
  className?: string;
}

type BarRole = "none" | "edit" | "conflict" | "kept" | "lost";

type CardVars = CSSProperties & { "--ui-crc-n": number };
type LinkVars = CSSProperties & { "--a": number; "--b": number };

interface Span {
  agentId: string;
  span: [number, number] | null;
  summary?: string;
  active?: boolean;
}

interface CleanFile {
  path: string;
  edits: Span[];
}

interface Overlap {
  agents: string[];
  from: number;
  to: number;
}

const TIP_WORD: Record<BarRole, string> = {
  none: "",
  edit: "Changed",
  conflict: "Conflict",
  kept: "Kept",
  lost: "Left out",
};

const KPI_WORD = {
  files: ["File", "Files"],
  conflicts: ["Conflict", "Conflicts"],
  kept: ["Kept", "Kept"],
} as const;

const num = (value: number): string => value.toLocaleString("en-US");

const plural = (value: number, word: string, many = `${word}s`): string =>
  `${num(value)} ${value === 1 ? word : many}`;

const lineRange = ([from, to]: [number, number]): string =>
  from === to ? `line ${num(from)}` : `lines ${num(from)}–${num(to)}`;

/** A pair's line span, ordered; null when neither end is a number. */
function spanOf(lines: WatchEdit["lines"] | undefined): [number, number] | null {
  if (!Array.isArray(lines)) return null;
  const first = lines[0];
  const second = lines[1];
  const low = Number.isFinite(first) ? first : second;
  const high = Number.isFinite(second) ? second : first;
  if (!Number.isFinite(low) || !Number.isFinite(high)) return null;
  return [Math.min(low, high), Math.max(low, high)];
}

function splitPath(path: string): [string, string] {
  const cut = path.lastIndexOf("/") + 1;
  return [path.slice(0, cut), path.slice(cut)];
}

/** Every agent whose lines cross someone else's on this file, with the joined span. */
function overlaps(edits: Span[]): Overlap | null {
  const agents = new Set<string>();
  let from = Number.POSITIVE_INFINITY;
  let to = Number.NEGATIVE_INFINITY;
  edits.forEach((edit, index) => {
    for (const other of edits.slice(index + 1)) {
      if (!edit.span || !other.span) continue;
      if (edit.agentId === other.agentId) continue;
      if (edit.span[0] > other.span[1] || other.span[0] > edit.span[1]) continue;
      agents.add(edit.agentId).add(other.agentId);
      from = Math.min(from, edit.span[0], other.span[0]);
      to = Math.max(to, edit.span[1], other.span[1]);
    }
  });
  return agents.size > 0 ? { agents: [...agents], from, to } : null;
}

// Avatar mark shared by the headers, the rows and the settle list.
function Mark({ agent }: { agent: WatchAgent }) {
  const [broken, setBroken] = useState(false);
  const logo = agent.avatar && !broken;
  const initials = agent.name
    .trim()
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word))
    .filter((word) => !/^(jr|sr|ii|iii|iv)\.?$/i.test(word));
  const letters =
    (initials.length > 1 ? [initials[0], initials[initials.length - 1]] : initials)
      .map((word) => (word ?? "").charAt(0))
      .join("")
      .toUpperCase() ||
    agent.name.charAt(0) ||
    "?";
  return (
    <span
      className="ui-crc__avatar"
      data-logo={logo ? "" : undefined}
      onErrorCapture={() => setBroken(true)}
    >
      {logo ? agent.avatar : letters}
    </span>
  );
}

function Legend({ place }: { place: "head" | "foot" }) {
  return (
    <span className="ui-crc__legend" data-place={place} aria-hidden="true">
      <span>
        <span className="ui-crc__bar-s" data-role="edit" data-key=""></span>
        Changed
      </span>
      <span>
        <span className="ui-crc__bar-s" data-role="conflict" data-key=""></span>
        Conflict
      </span>
      <span>
        <span className="ui-crc__bar-s" data-role="kept" data-key=""></span>
        Kept
      </span>
    </span>
  );
}

export function ConflictRadar({
  agents,
  files,
  title = "Parallel work",
  resolved,
  onResolve,
  onMerge,
  className,
}: ConflictRadarProps) {
  const [ownPicks, setOwnPicks] = useState<Record<string, string>>({});
  const picks = resolved ?? ownPicks;
  const [focusPath, setFocusPath] = useState<string | null>(null);
  const closeTimer = useRef(0);

  useEffect(
    () => () => window.clearTimeout(closeTimer.current),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the timer ref is stable
    [],
  );

  const roster: WatchAgent[] = [];
  for (const agent of agents ?? []) {
    if (!agent) continue;
    if (roster.some((entry) => entry.id === agent.id)) continue;
    roster.push({ ...agent, name: agent.name.trim() || agent.id });
  }

  const rows: CleanFile[] = [];
  for (const file of files ?? []) {
    if (!file) continue;
    const edits: Span[] = [];
    for (const edit of file.edits ?? []) {
      if (!edit || !roster.some((agent) => agent.id === edit.agentId)) continue;
      edits.push({
        agentId: edit.agentId,
        summary: edit.summary,
        active: edit.active,
        span: spanOf(edit.lines),
      });
    }
    const existing = rows.find((row) => row.path === file.path);
    if (existing) existing.edits.push(...edits);
    else rows.push({ path: file.path ?? "", edits });
  }

  const named = (agentId: string): WatchAgent | undefined =>
    roster.find((agent) => agent.id === agentId);

  const board = rows.map((row) => {
    const conflict = overlaps(row.edits);
    const pick =
      conflict && picks[row.path] !== undefined && conflict.agents.includes(picks[row.path]!)
        ? picks[row.path]
        : undefined;
    const state: "conflict" | "settled" | "clean" = conflict
      ? pick
        ? "settled"
        : "conflict"
      : "clean";
    return { file: row, conflict, pick, state };
  });

  const open = board.filter((entry) => entry.state === "conflict");
  const overlapping = board.filter((entry) => entry.conflict);
  const shown =
    board.find((entry) => entry.conflict && entry.file.path === focusPath) ??
    open[0] ??
    overlapping[overlapping.length - 1];

  const stillRunning = roster.filter((agent) => agent.status !== "done").length;
  const branches = roster.filter((agent) =>
    board.some((entry) => entry.file.edits.some((edit) => edit.agentId === agent.id)),
  ).length;
  const mergeReady = open.length === 0 && stillRunning === 0 && branches > 0;

  const mergeLabel = open.length
    ? `${plural(open.length, "conflict")} to settle`
    : stillRunning
      ? `Waiting for ${plural(stillRunning, "agent")}`
      : branches
        ? `Merge ${plural(branches, "branch", "branches")}`
        : "Nothing to merge";

  const settle = (path: string, agentId: string): void => {
    if (resolved === undefined) setOwnPicks((current) => ({ ...current, [path]: agentId }));
    onResolve?.(path, agentId);
    setFocusPath(path);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setFocusPath(null), 700);
  };

  const statsOf = (agentId: string) => {
    const touched = board.filter((entry) =>
      entry.file.edits.some((edit) => edit.agentId === agentId),
    );
    return {
      files: touched.length,
      conflicts: touched.filter(
        (entry) => entry.state === "conflict" && entry.conflict?.agents.includes(agentId),
      ).length,
      kept: touched.filter((entry) => entry.pick === agentId).length,
    };
  };

  const calm = stillRunning
    ? `Watching ${plural(stillRunning, "agent")} for overlaps`
    : branches > 1
      ? "No overlaps – the branches merge cleanly"
      : branches
        ? "No overlaps – the branch merges cleanly"
        : "No changes yet";

  return (
    <div className={cn("ui-crc", className)}>
      <div className="ui-crc__card" style={{ "--ui-crc-n": roster.length } as CardVars}>
        <header className="ui-crc__bar">
          <span className="ui-crc__radar">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle
                cx="8"
                cy="8"
                r="6.4"
                stroke="currentColor"
                strokeWidth="1.3"
                opacity="0.45"
              />
              <circle cx="8" cy="8" r="3.3" stroke="currentColor" strokeWidth="1.3" opacity="0.7" />
              <path
                d="M8 8 12.6 3.4"
                stroke="currentColor"
                strokeWidth="1.3"
                strokeLinecap="round"
              />
              <circle cx="11.2" cy="10.6" r="1.3" fill="currentColor" />
            </svg>
          </span>
          <span className="ui-crc__title" title={title}>
            {title}
          </span>
          <Button
            unstyled
            type="button"
            className="ui-crc__merge"
            data-ready={mergeReady ? "" : undefined}
            disabled={!mergeReady}
            onClick={() => onMerge?.()}
          >
            <span key={mergeReady ? "ready" : open.length ? `open${open.length}` : "wait"}>
              {mergeLabel}
            </span>
          </Button>
        </header>

        <div className="ui-crc__grid" role="table" aria-label="Files by agent">
          <div className="ui-crc__row" data-head="" role="row">
            <span className="ui-crc__file" role="columnheader">
              <span className="ui-crc__sr">File</span>
              <Legend place="head" />
            </span>
            <span className="ui-crc__cells">
              {roster.map((agent, index) => {
                const working = agent.status !== "done";
                const stat = statsOf(agent.id);
                return (
                  <span
                    key={agent.id}
                    className="ui-crc__head"
                    role="columnheader"
                    data-status={working ? "running" : "done"}
                    data-last={index === roster.length - 1 ? "true" : undefined}
                  >
                    <Mark agent={agent} />
                    <span className="ui-crc__hname" title={agent.name}>
                      {agent.name}
                    </span>
                    <span className="ui-crc__sr">{working ? ", working" : ", done"}</span>
                    <span className="ui-crc__kpi" aria-hidden="true">
                      <span className="ui-crc__kpitop">
                        <Mark agent={agent} />
                        <b>{agent.name}</b>
                        <span className="ui-crc__kpistate">{working ? "Working" : "Done"}</span>
                      </span>
                      {agent.model ? <span className="ui-crc__kpimodel">{agent.model}</span> : null}
                      <span className="ui-crc__kpis">
                        {(["files", "conflicts", "kept"] as const).map((key) => {
                          const count = stat[key];
                          return (
                            <span
                              key={key}
                              data-kpi={key}
                              data-zero={count === 0 ? "true" : undefined}
                            >
                              <b>{num(count)}</b>
                              {KPI_WORD[key][count === 1 ? 0 : 1]}
                            </span>
                          );
                        })}
                      </span>
                    </span>
                  </span>
                );
              })}
            </span>
          </div>

          {board.map(({ file, conflict, pick, state }, index) => {
            const [dir, fname] = splitPath(file.path);
            const cells = conflict
              ? conflict.agents
                  .map((agentId) => roster.findIndex((agent) => agent.id === agentId))
                  .filter((at) => at >= 0)
              : [];
            const content = (
              <>
                <span className="ui-crc__file" role="cell">
                  <span className="ui-crc__dot" data-state={state} aria-hidden="true"></span>
                  <span className="ui-crc__sr">
                    {state === "conflict" ? "Conflict: " : state === "settled" ? "Settled: " : ""}
                  </span>
                  <span className="ui-crc__path" title={file.path}>
                    <span className="ui-crc__dir">{dir}</span>
                    <span className="ui-crc__fname">{fname}</span>
                  </span>
                </span>
                <span className="ui-crc__cells">
                  {cells.length > 1 ? (
                    <span
                      className="ui-crc__link"
                      style={
                        {
                          "--a": Math.min(...cells),
                          "--b": Math.max(...cells),
                        } as LinkVars
                      }
                      aria-hidden="true"
                      key={conflict?.agents.join()}
                    ></span>
                  ) : null}
                  {roster.map((agent, at) => {
                    const edit = file.edits.find((entry) => entry.agentId === agent.id);
                    const clashing = conflict?.agents.includes(agent.id) ?? false;
                    const role: BarRole = edit
                      ? pick && clashing
                        ? pick === agent.id
                          ? "kept"
                          : "lost"
                        : clashing
                          ? "conflict"
                          : "edit"
                      : "none";
                    const writing = Boolean(edit?.active) && !pick;
                    const others =
                      clashing && !pick
                        ? conflict!.agents
                            .filter((agentId) => agentId !== agent.id)
                            .map((agentId) => named(agentId)?.name ?? agentId)
                        : [];
                    return (
                      <span
                        key={agent.id}
                        className="ui-crc__cell"
                        role="cell"
                        data-last={at === roster.length - 1 ? "true" : undefined}
                      >
                        <span
                          className="ui-crc__bar-s"
                          data-role={role}
                          data-active={writing ? "" : undefined}
                        ></span>
                        {edit ? (
                          <span className="ui-crc__tip" data-role={role}>
                            <span className="ui-crc__tiptop">
                              <b>{agent.name}</b>
                              <span className="ui-crc__tipstate">
                                {writing ? "Writing…" : TIP_WORD[role]}
                              </span>
                            </span>
                            {edit.span || others.length > 0 ? (
                              <span className="ui-crc__tipmeta">
                                {[
                                  edit.span && lineRange(edit.span).replace(/^l/, "L"),
                                  others.length > 0 && `overlaps ${others.join(", ")}`,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            ) : null}
                          </span>
                        ) : null}
                      </span>
                    );
                  })}
                </span>
              </>
            );

            if (!conflict) {
              return (
                <div
                  key={file.path}
                  role="row"
                  className="ui-crc__row"
                  data-state={state}
                  data-alt={index % 2 === 1 ? "true" : undefined}
                >
                  {content}
                </div>
              );
            }

            return (
              <Button
                unstyled
                key={file.path}
                type="button"
                role="row"
                className="ui-crc__row"
                data-state={state}
                data-alt={index % 2 === 1 ? "true" : undefined}
                aria-pressed={shown?.file.path === file.path}
                onClick={() => setFocusPath(file.path)}
              >
                {content}
              </Button>
            );
          })}

          <Legend place="foot" />
        </div>

        <section className="ui-crc__pick" aria-live="polite">
          {shown?.conflict ? (
            <>
              <div className="ui-crc__phead">
                <span className="ui-crc__ptitle">
                  {shown.state === "settled" ? "Settled" : "Pick a way"}
                </span>
                <span
                  className="ui-crc__where"
                  title={`${shown.file.path === "" ? "the file" : shown.file.path} · ${lineRange([shown.conflict.from, shown.conflict.to])}`}
                >
                  {splitPath(shown.file.path)[1]}
                  {" · "}
                  {lineRange([shown.conflict.from, shown.conflict.to])}
                </span>
              </div>
              <div
                className="ui-crc__ways"
                role="radiogroup"
                aria-label={`Ways to settle ${shown.file.path}`}
              >
                {shown.conflict.agents.map((agentId) => {
                  const agent = named(agentId);
                  const edit = shown.file.edits.find((entry) => entry.agentId === agentId);
                  const retained = shown.pick === agentId;
                  return (
                    <Button
                      unstyled
                      key={agentId}
                      type="button"
                      role="radio"
                      aria-checked={retained}
                      className="ui-crc__way"
                      data-lost={shown.pick !== undefined && !retained ? "" : undefined}
                      onClick={() => settle(shown.file.path, agentId)}
                    >
                      <span className="ui-crc__wtop">
                        <Mark agent={agent ?? { id: agentId, name: agentId }} />
                        <span className="ui-crc__wname" title={agent?.name ?? agentId}>
                          {agent?.name ?? agentId}
                        </span>
                        {retained ? (
                          <span className="ui-crc__kept">
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 12 12"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="m2.8 6.3 2.1 2.1 4.3-4.6"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              ></path>
                            </svg>
                            {" Kept"}
                          </span>
                        ) : null}
                      </span>
                      <span className="ui-crc__summary" title={edit?.summary}>
                        {edit?.summary ||
                          (edit?.span ? `Changes ${lineRange(edit.span)}` : "Changes this file")}
                      </span>
                    </Button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="ui-crc__calm">{calm}</div>
          )}
        </section>
      </div>
    </div>
  );
}
