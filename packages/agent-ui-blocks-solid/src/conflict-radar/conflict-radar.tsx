/* oxlint-disable typescript/no-unnecessary-type-assertion jsx-a11y/role-supports-aria-props jsx-a11y/no-interactive-element-to-noninteractive-role */

/* Conflicts and settled files are pressable rows with a pressed state: table semantics and a
 * toggle on one element, as one element. */

import { For, Show, createMemo, createSignal, onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/conflict-radar/conflict-radar.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export interface WatchAgent {
  id: string;
  name: string;
  model?: string;
  avatar?: JSX.Element;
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

type CardVars = JSX.CSSProperties & { "--ui-crc-n": number };
type LinkVars = JSX.CSSProperties & { "--a": number; "--b": number };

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
function Mark(props: { agent: WatchAgent }) {
  const [broken, setBroken] = createSignal(false);
  let avatarEl: HTMLElement | undefined;
  const onError = (): void => {
    setBroken(() => true);
  };
  onSettled(() => () => {
    avatarEl?.removeEventListener("error", onError, true);
  });
  const logo = (): boolean => Boolean(props.agent.avatar) && !broken();
  const initials = (): string[] =>
    props.agent.name
      .trim()
      .split(/\s+/)
      .filter((word) => /^\p{L}/u.test(word))
      .filter((word) => !/^(jr|sr|ii|iii|iv)\.?$/i.test(word));
  const letters = (): string => {
    const parts = initials();
    return (
      (parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts)
        .map((word) => (word ?? "").charAt(0))
        .join("")
        .toUpperCase() ||
      props.agent.name.charAt(0) ||
      "?"
    );
  };
  return (
    <span
      class="ui-crc__avatar"
      data-logo={logo() ? "" : undefined}
      ref={(element) => {
        avatarEl = element;
        element.addEventListener("error", onError, true);
      }}
    >
      {logo() ? props.agent.avatar : letters()}
    </span>
  );
}

function Legend(props: { place: "head" | "foot" }) {
  return (
    <span class="ui-crc__legend" data-place={props.place} aria-hidden="true">
      <span>
        <span class="ui-crc__bar-s" data-role="edit" data-key=""></span>
        Changed
      </span>
      <span>
        <span class="ui-crc__bar-s" data-role="conflict" data-key=""></span>
        Conflict
      </span>
      <span>
        <span class="ui-crc__bar-s" data-role="kept" data-key=""></span>
        Kept
      </span>
    </span>
  );
}

export function ConflictRadar(props: ConflictRadarProps): JSX.Element {
  const [ownPicks, setOwnPicks] = createSignal<Record<string, string>>({});
  const [focusPath, setFocusPath] = createSignal<string | null>(null);
  let closeTimer = 0;

  onSettled(() => () => {
    window.clearTimeout(closeTimer);
  });

  const picks = (): Record<string, string> => props.resolved ?? ownPicks();

  const roster = createMemo<WatchAgent[]>(() => {
    const out: WatchAgent[] = [];
    for (const agent of props.agents ?? []) {
      if (!agent) continue;
      if (out.some((entry) => entry.id === agent.id)) continue;
      out.push({ ...agent, name: agent.name.trim() || agent.id });
    }
    return out;
  });

  const rows = createMemo<CleanFile[]>(() => {
    const out: CleanFile[] = [];
    for (const file of props.files ?? []) {
      if (!file) continue;
      const edits: Span[] = [];
      for (const edit of file.edits ?? []) {
        if (!edit || !roster().some((agent) => agent.id === edit.agentId)) continue;
        edits.push({
          agentId: edit.agentId,
          summary: edit.summary,
          active: edit.active,
          span: spanOf(edit.lines),
        });
      }
      const existing = out.find((row) => row.path === file.path);
      if (existing) existing.edits.push(...edits);
      else out.push({ path: file.path ?? "", edits });
    }
    return out;
  });

  const named = (agentId: string): WatchAgent | undefined =>
    roster().find((agent) => agent.id === agentId);

  interface BoardEntry {
    file: CleanFile;
    conflict: Overlap | null;
    pick: string | undefined;
    state: "conflict" | "settled" | "clean";
  }

  const board = createMemo<BoardEntry[]>(() => {
    const current = picks();
    return rows().map((row) => {
      const conflict = overlaps(row.edits);
      const pick =
        conflict && current[row.path] !== undefined && conflict.agents.includes(current[row.path]!)
          ? current[row.path]
          : undefined;
      const state: "conflict" | "settled" | "clean" = conflict
        ? pick
          ? "settled"
          : "conflict"
        : "clean";
      return { file: row, conflict, pick, state };
    });
  });

  const open = createMemo(() => board().filter((entry) => entry.state === "conflict"));
  const overlapping = createMemo(() => board().filter((entry) => entry.conflict));
  const shown = createMemo(() => {
    const focused = focusPath();
    return (
      board().find((entry) => entry.conflict && entry.file.path === focused) ??
      open()[0] ??
      overlapping()[overlapping().length - 1]
    );
  });

  const stillRunning = createMemo(() => roster().filter((agent) => agent.status !== "done").length);
  const branches = createMemo(
    () =>
      roster().filter((agent) =>
        board().some((entry) => entry.file.edits.some((edit) => edit.agentId === agent.id)),
      ).length,
  );
  const mergeReady = createMemo(
    () => open().length === 0 && stillRunning() === 0 && branches() > 0,
  );

  const mergeLabel = createMemo(() => {
    if (open().length) return `${plural(open().length, "conflict")} to settle`;
    if (stillRunning()) return `Waiting for ${plural(stillRunning(), "agent")}`;
    if (branches()) return `Merge ${plural(branches(), "branch", "branches")}`;
    return "Nothing to merge";
  });

  const settle = (path: string, agentId: string): void => {
    if (props.resolved === undefined) setOwnPicks((current) => ({ ...current, [path]: agentId }));
    props.onResolve?.(path, agentId);
    setFocusPath(() => path);
    window.clearTimeout(closeTimer);
    closeTimer = window.setTimeout(() => setFocusPath(() => null), 700);
  };

  const statsOf = (agentId: string) => {
    const touched = board().filter((entry) =>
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

  const calm = (): string => {
    if (stillRunning()) return `Watching ${plural(stillRunning(), "agent")} for overlaps`;
    if (branches() > 1) return "No overlaps – the branches merge cleanly";
    if (branches()) return "No overlaps – the branch merges cleanly";
    return "No changes yet";
  };

  return (
    <div class={cn("ui-crc", props.className)}>
      <div class="ui-crc__card" style={{ "--ui-crc-n": roster().length } as CardVars}>
        <header class="ui-crc__bar">
          <span class="ui-crc__radar">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <circle
                cx="8"
                cy="8"
                r="6.4"
                stroke="currentColor"
                stroke-width="1.3"
                opacity="0.45"
              />
              <circle
                cx="8"
                cy="8"
                r="3.3"
                stroke="currentColor"
                stroke-width="1.3"
                opacity="0.7"
              />
              <path
                d="M8 8 12.6 3.4"
                stroke="currentColor"
                stroke-width="1.3"
                stroke-linecap="round"
              />
              <circle cx="11.2" cy="10.6" r="1.3" fill="currentColor" />
            </svg>
          </span>
          <span class="ui-crc__title" title={props.title ?? "Parallel work"}>
            {props.title ?? "Parallel work"}
          </span>
          <Button
            unstyled
            type="button"
            class="ui-crc__merge"
            data-ready={mergeReady() ? "" : undefined}
            disabled={!mergeReady()}
            onClick={() => props.onMerge?.()}
          >
            <span>{mergeLabel()}</span>
          </Button>
        </header>

        <div class="ui-crc__grid" role="table" aria-label="Files by agent">
          <div class="ui-crc__row" data-head="" role="row">
            <span class="ui-crc__file" role="columnheader">
              <span class="ui-crc__sr">File</span>
              <Legend place="head" />
            </span>
            <span class="ui-crc__cells">
              <For each={roster()} keyed={(agent) => agent.id}>
                {(agent, index) => {
                  const working = (): boolean => agent().status !== "done";
                  const stat = () => statsOf(agent().id);
                  return (
                    <span
                      class="ui-crc__head"
                      role="columnheader"
                      data-status={working() ? "running" : "done"}
                      data-last={index() === roster().length - 1 ? "true" : undefined}
                    >
                      <Mark agent={agent()} />
                      <span class="ui-crc__hname" title={agent().name}>
                        {agent().name}
                      </span>
                      <span class="ui-crc__sr">{working() ? ", working" : ", done"}</span>
                      <span class="ui-crc__kpi" aria-hidden="true">
                        <span class="ui-crc__kpitop">
                          <Mark agent={agent()} />
                          <b>{agent().name}</b>
                          <span class="ui-crc__kpistate">{working() ? "Working" : "Done"}</span>
                        </span>
                        {agent().model ? (
                          <span class="ui-crc__kpimodel">{agent().model}</span>
                        ) : null}
                        <span class="ui-crc__kpis">
                          <For each={["files", "conflicts", "kept"] as const}>
                            {(key) => {
                              const count = (): number => stat()[key];
                              return (
                                <span data-kpi={key} data-zero={count() === 0 ? "true" : undefined}>
                                  <b>{num(count())}</b>
                                  {KPI_WORD[key][count() === 1 ? 0 : 1]}
                                </span>
                              );
                            }}
                          </For>
                        </span>
                      </span>
                    </span>
                  );
                }}
              </For>
            </span>
          </div>

          <For each={board()} keyed={(entry) => entry.file.path}>
            {(entry, index) => {
              const conflict = (): Overlap | null => entry().conflict;
              const state = (): "conflict" | "settled" | "clean" => entry().state;
              const cells = (): number[] =>
                entry().conflict
                  ? entry()
                      .conflict!.agents.map((agentId) =>
                        roster().findIndex((agent) => agent.id === agentId),
                      )
                      .filter((at) => at >= 0)
                  : [];
              const dir = (): string => splitPath(entry().file.path)[0];
              const fname = (): string => splitPath(entry().file.path)[1];
              const path = (): string => entry().file.path;
              const editOf = (agentId: string): Span | undefined =>
                entry().file.edits.find((span) => span.agentId === agentId);

              const content = () => (
                <>
                  <span class="ui-crc__file" role="cell">
                    <span class="ui-crc__dot" data-state={state()} aria-hidden="true"></span>
                    <span class="ui-crc__sr">
                      {state() === "conflict"
                        ? "Conflict: "
                        : state() === "settled"
                          ? "Settled: "
                          : ""}
                    </span>
                    <span class="ui-crc__path" title={path()}>
                      <span class="ui-crc__dir">{dir()}</span>
                      <span class="ui-crc__fname">{fname()}</span>
                    </span>
                  </span>
                  <span class="ui-crc__cells">
                    <Show when={cells().length > 1}>
                      <span
                        class="ui-crc__link"
                        style={
                          {
                            "--a": Math.min(...cells()),
                            "--b": Math.max(...cells()),
                          } as LinkVars
                        }
                        aria-hidden="true"
                      ></span>
                    </Show>
                    <For each={roster()} keyed={(agent) => agent.id}>
                      {(agent, at) => {
                        const edit = (): Span | undefined => editOf(agent().id);
                        const clashing = (): boolean =>
                          conflict()?.agents.includes(agent().id) ?? false;
                        const role = (): BarRole => {
                          const current = edit();
                          if (!current) return "none";
                          if (entry().pick && clashing()) {
                            return entry().pick === agent().id ? "kept" : "lost";
                          }
                          return clashing() ? "conflict" : "edit";
                        };
                        const writing = (): boolean => Boolean(edit()?.active) && !entry().pick;
                        const others = (): string[] =>
                          clashing() && !entry().pick
                            ? conflict()!
                                .agents.filter((agentId) => agentId !== agent().id)
                                .map((agentId) => named(agentId)?.name ?? agentId)
                            : [];
                        const meta = (): string => {
                          const current = edit();
                          return [
                            current?.span && lineRange(current.span).replace(/^l/, "L"),
                            others().length > 0 && `overlaps ${others().join(", ")}`,
                          ]
                            .filter(Boolean)
                            .join(" · ");
                        };
                        return (
                          <span
                            class="ui-crc__cell"
                            role="cell"
                            data-last={at() === roster().length - 1 ? "true" : undefined}
                          >
                            <span
                              class="ui-crc__bar-s"
                              data-role={role()}
                              data-active={writing() ? "" : undefined}
                            ></span>
                            <Show when={edit()}>
                              <span class="ui-crc__tip" data-role={role()}>
                                <span class="ui-crc__tiptop">
                                  <b>{agent().name}</b>
                                  <span class="ui-crc__tipstate">
                                    {writing() ? "Writing…" : TIP_WORD[role()]}
                                  </span>
                                </span>
                                <Show when={meta() !== ""}>
                                  <span class="ui-crc__tipmeta">{meta()}</span>
                                </Show>
                              </span>
                            </Show>
                          </span>
                        );
                      }}
                    </For>
                  </span>
                </>
              );

              return (
                <Show
                  when={conflict()}
                  fallback={
                    <div
                      role="row"
                      class="ui-crc__row"
                      data-state={state()}
                      data-alt={index() % 2 === 1 ? "true" : undefined}
                    >
                      {content()}
                    </div>
                  }
                >
                  <Button
                    unstyled
                    type="button"
                    role="row"
                    class="ui-crc__row"
                    data-state={state()}
                    data-alt={index() % 2 === 1 ? "true" : undefined}
                    aria-pressed={shown()?.file.path === path() ? "true" : "false"}
                    onClick={() => setFocusPath(() => path())}
                  >
                    {content()}
                  </Button>
                </Show>
              );
            }}
          </For>

          <Legend place="foot" />
        </div>

        <section class="ui-crc__pick" aria-live="polite">
          <Show
            when={shown()?.conflict ? shown() : undefined}
            fallback={<div class="ui-crc__calm">{calm()}</div>}
          >
            {(current) => (
              <>
                <div class="ui-crc__phead">
                  <span class="ui-crc__ptitle">
                    {current().state === "settled" ? "Settled" : "Pick a way"}
                  </span>
                  <span
                    class="ui-crc__where"
                    title={`${current().file.path === "" ? "the file" : current().file.path} · ${lineRange([current().conflict!.from, current().conflict!.to])}`}
                  >
                    {splitPath(current().file.path)[1]}
                    {" · "}
                    {lineRange([current().conflict!.from, current().conflict!.to])}
                  </span>
                </div>
                <div
                  class="ui-crc__ways"
                  role="radiogroup"
                  aria-label={`Ways to settle ${current().file.path}`}
                >
                  <For each={current().conflict!.agents}>
                    {(agentId) => {
                      const agent = (): WatchAgent | undefined => named(agentId);
                      const edit = (): Span | undefined =>
                        current().file.edits.find((entry) => entry.agentId === agentId);
                      const retained = (): boolean => current().pick === agentId;
                      return (
                        <Button
                          unstyled
                          type="button"
                          role="radio"
                          aria-checked={retained() ? "true" : "false"}
                          class="ui-crc__way"
                          data-lost={current().pick !== undefined && !retained() ? "" : undefined}
                          onClick={() => settle(current().file.path, agentId)}
                        >
                          <span class="ui-crc__wtop">
                            <Mark agent={agent() ?? { id: agentId, name: agentId }} />
                            <span class="ui-crc__wname" title={agent()?.name ?? agentId}>
                              {agent()?.name ?? agentId}
                            </span>
                            <Show when={retained()}>
                              <span class="ui-crc__kept">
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
                                    stroke-width="1.5"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                  ></path>
                                </svg>
                                {" Kept"}
                              </span>
                            </Show>
                          </span>
                          <span class="ui-crc__summary" title={edit()?.summary}>
                            {edit()?.summary ||
                              (edit()?.span
                                ? `Changes ${lineRange(edit()!.span!)}`
                                : "Changes this file")}
                          </span>
                        </Button>
                      );
                    }}
                  </For>
                </div>
              </>
            )}
          </Show>
        </section>
      </div>
    </div>
  );
}
