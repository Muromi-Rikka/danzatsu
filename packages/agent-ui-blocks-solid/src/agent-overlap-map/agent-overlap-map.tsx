import { For, Show, createEffect, createMemo, createSignal, onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-overlap-map/agent-overlap-map.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type OverlapSeverity = "high" | "medium" | "low";

export interface OverlapPerson {
  id: string;
  name: string;
  note?: string;
}

export interface OverlapSide {
  personId: string;
  agentName: string;
  harness?: string;
}

export interface OverlapConflict {
  id: string;
  label: string;
  title: string;
  severity: OverlapSeverity;
  sides: OverlapSide[];
}

export interface OverlapHarness {
  name?: string;
  logo?: JSX.Element;
}

export interface AgentOverlapMapProps {
  people: OverlapPerson[];
  conflicts: OverlapConflict[];
  harnesses?: Record<string, OverlapHarness>;
  selectedConflictId?: string | null;
  selectedPersonId?: string | null;
  highlightedConflictId?: string | null;
  onSelectConflict?: (id: string | null) => void;
  onSelectPerson?: (id: string | null) => void;
  onHighlightConflict?: (id: string | null) => void;
  height?: number;
  title?: string;
  className?: string;
}

const SEVERITY_WORD: Record<OverlapSeverity, string> = {
  high: "Needs a decision",
  medium: "Heads-up",
  low: "Minor",
};

const NO_HARNESSES: Record<string, OverlapHarness> = {};
const FALLBACK_WIDTH = 640;
const AGENT_ROW = 44;
const BADGE_ROW = 40;
const PAD = 34;
const COLUMN = 196;

/** A stable colour per agent position, spread across the map. */
const MARK_COLOR = [
  "rgba(166, 81, 240, 0.85)",
  "var(--ui-aomc-agent)",
  "rgba(238, 62, 158, 0.78)",
  "rgba(166, 81, 240, 0.85)",
  "rgba(95, 200, 138, 0.8)",
  "rgba(242, 138, 46, 0.82)",
  "rgba(20, 179, 240, 0.8)",
  "rgba(20, 179, 240, 0.8)",
  "var(--ui-aomc-agent)",
];

type AgentStyle = JSX.CSSProperties & { "--ui-aomc-m": string };

interface AgentEntry {
  key: string;
  person: OverlapPerson;
  agentName: string;
  harness?: OverlapHarness;
  conflicts: OverlapConflict[];
}

/** Nine cells lit in a pattern derived from the agent, so people stay recognisable. */
function markPattern(seed: string): boolean[] {
  let hash = 0;
  for (let index = 0; index < seed.length; index += 1) {
    hash = (hash * 31 + seed.charCodeAt(index)) >>> 0;
  }
  return Array.from({ length: 9 }, (_, index) => ((hash >>> (index * 3)) & 7) > 2);
}

const CELL_DELAY = [0, 120, 240, 120, 240, 360, 240, 360, 480];
const DOT_SLOTS = CELL_DELAY.map((delay, slot) => ({ slot, delay }));

function mark(seed: string, full: boolean, animated = true): JSX.Element {
  const pattern = markPattern(seed);
  return (
    <>
      <For each={DOT_SLOTS}>
        {(dot) => (
          <i
            data-on={full || pattern[dot.slot] ? "" : undefined}
            style={animated ? { "animation-delay": `${dot.delay}ms` } : undefined}
          />
        )}
      </For>
    </>
  );
}

function firstWord(name: string): string {
  for (const word of name.trim().split(/\s+/)) {
    if (/\p{L}/u.test(word)) return word;
  }
  return name.trim();
}

function severityOf(conflicts: OverlapConflict[]): OverlapSeverity {
  if (conflicts.some((entry) => entry.severity === "high")) return "high";
  if (conflicts.some((entry) => entry.severity === "medium")) return "medium";
  return "low";
}

export function AgentOverlapMap(props: AgentOverlapMapProps): JSX.Element {
  const [openConflict, setOpenConflict] = createSignal<string | null>(null);
  const [openPerson, setOpenPerson] = createSignal<string | null>(null);
  const [hoverConflict, setHoverConflict] = createSignal<string | null>(null);
  const [hoverPerson, setHoverPerson] = createSignal<string | null>(null);
  const [mapWidth, setMapWidth] = createSignal(0);

  let rootEl: HTMLElement | undefined;
  let mapEl: HTMLDivElement | undefined;
  let openerEl: HTMLElement | undefined;

  const selectedConflict = (): string | null =>
    props.selectedConflictId === undefined ? openConflict() : props.selectedConflictId;
  const selectedPerson = (): string | null =>
    props.selectedPersonId === undefined ? openPerson() : props.selectedPersonId;
  const litConflict = (): string | null =>
    props.highlightedConflictId === undefined ? hoverConflict() : props.highlightedConflictId;

  const personById = createMemo(() => new Map(props.people.map((entry) => [entry.id, entry])));

  const shown = createMemo<OverlapConflict[]>(() => {
    const known = personById();
    return props.conflicts.flatMap((conflict) => {
      const seen = new Set<string>();
      const sides = conflict.sides.filter((side) => {
        if (!known.has(side.personId)) return false;
        const key = `${side.personId}:${side.agentName}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      return sides.length === 0 ? [] : [{ ...conflict, sides }];
    });
  });

  const agents = createMemo<AgentEntry[]>(() => {
    const out: AgentEntry[] = [];
    const all = shown();
    const harnesses = props.harnesses ?? NO_HARNESSES;
    for (const person of props.people) {
      const names = new Set<string>();
      for (const conflict of all) {
        for (const side of conflict.sides) {
          if (side.personId === person.id) names.add(side.agentName);
        }
      }
      for (const agentName of [...names].toSorted((left, right) => left.localeCompare(right))) {
        const involved = all.filter((conflict) =>
          conflict.sides.some(
            (side) => side.personId === person.id && side.agentName === agentName,
          ),
        );
        const harnessKey = all
          .flatMap((conflict) => conflict.sides)
          .find((side) => side.personId === person.id && side.agentName === agentName)?.harness;
        out.push({
          key: `${person.id}:${agentName}`,
          person,
          agentName,
          harness: harnessKey === undefined ? undefined : harnesses[harnessKey],
          conflicts: involved,
        });
      }
    }
    return out;
  });

  const inSync = createMemo(() =>
    props.people.filter(
      (person) =>
        !shown().some((conflict) => conflict.sides.some((side) => side.personId === person.id)),
    ),
  );

  onSettled(() => {
    const node = mapEl;
    if (!node || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) setMapWidth(() => entry.contentRect.width);
    });
    observer.observe(node);
    setMapWidth(() => node.clientWidth);
    return () => observer.disconnect();
  });

  const pickConflict = (id: string | null): void => {
    if (props.selectedConflictId === undefined) setOpenConflict(() => id);
    if (id !== null) {
      if (props.selectedPersonId === undefined) setOpenPerson(() => null);
      props.onSelectPerson?.(null);
    }
    props.onSelectConflict?.(id);
  };

  const pickPerson = (id: string | null): void => {
    if (props.selectedPersonId === undefined) setOpenPerson(() => id);
    if (id !== null) {
      if (props.selectedConflictId === undefined) setOpenConflict(() => null);
      props.onSelectConflict?.(null);
    }
    props.onSelectPerson?.(id);
  };

  const point = (id: string | null): void => {
    if (props.highlightedConflictId === undefined) setHoverConflict(() => id);
    props.onHighlightConflict?.(id);
  };

  const closeAll = (): void => {
    if (props.selectedConflictId === undefined) setOpenConflict(() => null);
    if (props.selectedPersonId === undefined) setOpenPerson(() => null);
    props.onSelectConflict?.(null);
    props.onSelectPerson?.(null);
  };

  createEffect(
    () => [selectedConflict(), selectedPerson()] as const,
    ([conflict, person]) => {
      if (conflict === null && person === null) return undefined;
      const onKey = (event: KeyboardEvent): void => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        closeAll();
        openerEl?.focus();
      };
      const onDown = (event: PointerEvent): void => {
        const target = event.target;
        if (target instanceof Node && rootEl?.contains(target)) return;
        closeAll();
      };
      document.addEventListener("keydown", onKey);
      document.addEventListener("pointerdown", onDown);
      return () => {
        document.removeEventListener("keydown", onKey);
        document.removeEventListener("pointerdown", onDown);
      };
    },
  );

  const width = (): number => mapWidth() || FALLBACK_WIDTH;
  const narrow = (): boolean => mapWidth() > 0 && mapWidth() < 560;
  const leftAgents = (): AgentEntry[] => {
    const list = agents();
    return narrow() ? list : list.slice(0, Math.ceil(list.length / 2));
  };
  const rightAgents = (): AgentEntry[] => {
    const list = agents();
    return narrow() ? [] : list.slice(Math.ceil(list.length / 2));
  };
  const mapHeight = createMemo(() => {
    const badgeCount = shown().length;
    const columns = Math.max(leftAgents().length, rightAgents().length);
    return Math.max(
      props.height ?? 0,
      badgeCount > 0 ? (badgeCount - 1) * BADGE_ROW + PAD * 2 : 0,
      columns > 0 ? (columns - 1) * AGENT_ROW + PAD * 2 : 0,
    );
  });

  const badgeTop = (index: number): number => {
    const badgeCount = shown().length;
    return mapHeight() / 2 + (index - (badgeCount - 1) / 2) * BADGE_ROW;
  };
  const agentTop = (index: number, count: number): number =>
    mapHeight() / 2 + (index - (count - 1) / 2) * AGENT_ROW;

  const selectedConflictEntry = createMemo(() => {
    const selected = selectedConflict();
    return selected === null ? undefined : shown().find((entry) => entry.id === selected);
  });
  const selectedAgent = createMemo(() => {
    const selected = selectedPerson();
    return selected === null ? undefined : agents().find((entry) => entry.person.id === selected);
  });

  const near = (agent: AgentEntry): boolean => {
    const entry = selectedConflictEntry();
    if (entry) {
      return entry.sides.some(
        (side) => side.personId === agent.person.id && side.agentName === agent.agentName,
      );
    }
    const person = selectedPerson();
    if (person !== null) return agent.person.id === person;
    const lit = litConflict();
    if (lit !== null) {
      const conflict = shown().find((item) => item.id === lit);
      return (
        conflict?.sides.some(
          (side) => side.personId === agent.person.id && side.agentName === agent.agentName,
        ) ?? false
      );
    }
    const hovered = hoverPerson();
    if (hovered !== null) return agent.person.id === hovered;
    return false;
  };

  const mapLit = (): boolean => litConflict() !== null || hoverPerson() !== null;

  const drawerTop = (anchor: number, minHeight: number): { top: number; up: boolean } => {
    const below = anchor + 16;
    const up = below + minHeight > mapHeight();
    return { top: up ? anchor - 16 : below, up };
  };

  /** Keeps a card inside the map's width. */
  const drawerStyle = (left: number, top: number): JSX.CSSProperties => ({
    left: `${Math.max(6, Math.min(left, Math.max(6, width() - 246)))}px`,
    top: `${top}px`,
    "max-width": "240px",
  });

  return (
    <section
      ref={(element) => {
        rootEl = element;
      }}
      class={cn("ui-aomc", props.className)}
      aria-label={props.title ?? "Agent overlaps"}
    >
      <div class="ui-aomc__head">
        <span class="ui-aomc__title">
          <b>{props.title ?? "Agent overlaps"}</b>
          <span class="ui-aomc__count">{shown().length}</span>
        </span>
        <Show when={shown().length > 0}>
          <ul class="ui-aomc__legend" aria-label="Severity">
            <li>
              <i class="ui-aomc__dot" data-severity="high" aria-hidden="true" />
              {SEVERITY_WORD.high}
            </li>
            <li>
              <i class="ui-aomc__dot" data-severity="medium" aria-hidden="true" />
              {SEVERITY_WORD.medium}
            </li>
            <li>
              <i class="ui-aomc__dot" data-severity="low" aria-hidden="true" />
              {SEVERITY_WORD.low}
            </li>
          </ul>
        </Show>
      </div>

      <Show
        when={shown().length > 0}
        fallback={
          <p class="ui-aomc__empty">No overlaps right now – everyone’s agents are in sync</p>
        }
      >
        <div
          ref={(element) => {
            mapEl = element;
          }}
          class="ui-aomc__map"
          data-narrow={narrow() ? "" : undefined}
          data-lit={mapLit() ? "" : undefined}
          style={{ height: `${mapHeight()}px` }}
        >
          <svg
            class="ui-aomc__lines"
            width={width()}
            height={mapHeight()}
            viewBox={`0 0 ${width()} ${mapHeight()}`}
            aria-hidden="true"
          >
            <For each={shown()} keyed={(conflict) => conflict.id}>
              {(conflict, badgeIndex) => (
                <For each={conflict().sides}>
                  {(side) => {
                    const targetY = (): number => badgeTop(badgeIndex());
                    const targetX = (): number => (narrow() ? width() - 8 : width() / 2);
                    const agent = (): AgentEntry | undefined =>
                      agents().find(
                        (entry) =>
                          entry.person.id === side.personId && entry.agentName === side.agentName,
                      );
                    const left = (): boolean => leftAgents().includes(agent()!);
                    const index = (): number =>
                      left() ? leftAgents().indexOf(agent()!) : rightAgents().indexOf(agent()!);
                    const count = (): number =>
                      left() ? leftAgents().length : rightAgents().length;
                    const startY = (): number => agentTop(index(), count());
                    const startX = (): number =>
                      narrow() ? COLUMN : left() ? COLUMN : width() - COLUMN;
                    const reach = (): number => targetX() - startX();
                    const bend = (): number => Math.abs(reach()) * 0.55;
                    const lit = (): boolean =>
                      litConflict() === conflict().id || hoverPerson() === side.personId;
                    return (
                      <Show when={agent()}>
                        <path
                          class="ui-aomc__line"
                          data-severity={conflict().severity}
                          data-lit={lit() ? "" : undefined}
                          pathLength={conflict().severity === "low" ? undefined : 1}
                          d={`M${startX()} ${startY()} C${startX() + Math.sign(reach()) * bend()} ${startY()} ${
                            targetX() - Math.sign(reach()) * bend()
                          } ${targetY()} ${targetX()} ${targetY()}`}
                        />
                      </Show>
                    );
                  }}
                </For>
              )}
            </For>
          </svg>

          <For each={agents()} keyed={(agent) => agent.key}>
            {(agent) => {
              const left = (): boolean => leftAgents().includes(agent());
              const index = (): number =>
                left() ? leftAgents().indexOf(agent()) : rightAgents().indexOf(agent());
              const count = (): number => (left() ? leftAgents().length : rightAgents().length);
              const top = (): number => agentTop(index(), count());
              const isNear = (): boolean => near(agent());
              const style = (): AgentStyle => ({
                left: `${left() ? 0 : width() - COLUMN}px`,
                top: `${top()}px`,
                width: `${COLUMN}px`,
                "--ui-aomc-m":
                  MARK_COLOR[agents().indexOf(agent()) % MARK_COLOR.length] ??
                  "var(--ui-aomc-agent)",
                "animation-delay": `${agents().indexOf(agent()) * 40}ms`,
              });
              return (
                <Button
                  unstyled
                  type="button"
                  class="ui-aomc__agent"
                  data-key={`a:${agent().person.id}${agent().agentName}`}
                  data-side={left() ? "left" : "right"}
                  data-lit={isNear() ? "" : undefined}
                  data-near={isNear() ? "" : undefined}
                  aria-expanded={selectedAgent()?.key === agent().key ? "true" : "false"}
                  aria-label={`${agent().person.name}’s ${agent().agentName}, ${
                    agent().conflicts.length
                  } overlap${agent().conflicts.length === 1 ? "" : "s"}`}
                  style={style()}
                  onMouseEnter={() => setHoverPerson(() => agent().person.id)}
                  onMouseLeave={() => setHoverPerson(() => null)}
                  onFocusIn={() => setHoverPerson(() => agent().person.id)}
                  onFocusOut={() => setHoverPerson(() => null)}
                  onClick={(event) => {
                    openerEl = event.currentTarget;
                    pickPerson(selectedAgent()?.key === agent().key ? null : agent().person.id);
                  }}
                >
                  <span
                    class="ui-aomc__mark"
                    aria-hidden="true"
                    data-busy={isNear() ? "" : undefined}
                  >
                    {mark(agent().key, false)}
                  </span>
                  <span class="ui-aomc__who" dir="auto">
                    {firstWord(agent().person.name)}
                  </span>
                  <span class="ui-aomc__tool">
                    <Show when={agent().harness?.logo}>
                      <span class="ui-aomc__logo">{agent().harness?.logo}</span>
                    </Show>
                    <span dir="auto">{agent().harness?.name ?? agent().agentName}</span>
                  </span>
                </Button>
              );
            }}
          </For>

          <For each={shown()} keyed={(conflict) => conflict.id}>
            {(conflict, index) => {
              const top = (): number => badgeTop(index());
              const lit = (): boolean =>
                litConflict() === conflict().id ||
                (hoverPerson() !== null &&
                  conflict().sides.some((side) => side.personId === hoverPerson()));
              return (
                <Button
                  unstyled
                  type="button"
                  class="ui-aomc__badge"
                  data-key={`c:${conflict().id}`}
                  data-severity={conflict().severity}
                  data-end={narrow() ? "" : undefined}
                  data-lit={lit() ? "" : undefined}
                  aria-expanded={selectedConflict() === conflict().id ? "true" : "false"}
                  aria-label={`${conflict().label} – ${conflict().title}`}
                  style={{
                    left: narrow() ? undefined : `${width() / 2}px`,
                    right: narrow() ? "0px" : undefined,
                    top: `${top()}px`,
                    "max-width": "180px",
                    "animation-delay": `${160 + index() * 50}ms`,
                  }}
                  onMouseEnter={() => point(conflict().id)}
                  onMouseLeave={() => point(null)}
                  onFocusIn={() => point(conflict().id)}
                  onFocusOut={() => point(null)}
                  onClick={(event) => {
                    openerEl = event.currentTarget;
                    pickConflict(selectedConflict() === conflict().id ? null : conflict().id);
                  }}
                >
                  <span dir="auto">{conflict().label}</span>
                </Button>
              );
            }}
          </For>

          <Show when={selectedConflictEntry()}>
            {(entry) => (
              <ConflictCard
                conflict={entry()}
                top={drawerTop(badgeTop(shown().indexOf(entry())), 150)}
                left={narrow() ? width() - 248 : width() / 2}
                drawerStyle={drawerStyle}
                people={personById()}
                harnesses={props.harnesses ?? NO_HARNESSES}
              />
            )}
          </Show>

          <Show when={selectedAgent()}>
            {(agent) => (
              <AgentCard
                agent={agent()}
                index={agents().indexOf(agent())}
                total={agents().length}
                width={width()}
                narrow={narrow()}
                column={COLUMN}
                mapHeight={mapHeight()}
                drawerStyle={drawerStyle}
                side={leftAgents().includes(agent()) ? "left" : "right"}
              />
            )}
          </Show>
        </div>
      </Show>

      <Show when={inSync().length > 0}>
        <p class="ui-aomc__sync">
          <span class="ui-aomc__mark" data-full="" aria-hidden="true">
            {mark("sync", true)}
          </span>
          <span>
            {inSync()
              .map((person) => person.name)
              .join(", ")}{" "}
            {inSync().length === 1 ? "is" : "are"} in sync
          </span>
        </p>
      </Show>
    </section>
  );
}

interface ConflictCardProps {
  conflict: OverlapConflict;
  top: { top: number; up: boolean };
  left: number;
  drawerStyle: (left: number, top: number) => JSX.CSSProperties;
  people: Map<string, OverlapPerson>;
  harnesses: Record<string, OverlapHarness>;
}

function ConflictCard(props: ConflictCardProps) {
  return (
    <div
      class="ui-aomc__pop"
      data-up={props.top.up ? "" : undefined}
      style={props.drawerStyle(props.left, props.top.top)}
      role="dialog"
      aria-label={`${props.conflict.label} details`}
    >
      <div class="ui-aomc__pop-head">
        <span class="ui-aomc__chip" data-severity={props.conflict.severity}>
          {props.conflict.label}
        </span>
        <span class="ui-aomc__pop-sev">{SEVERITY_WORD[props.conflict.severity]}</span>
      </div>
      <p class="ui-aomc__pop-text ui-aomc__pop-text--ink">{props.conflict.title}</p>
      <ul class="ui-aomc__pop-list ui-aomc__pop-list--agents">
        <For each={props.conflict.sides}>
          {(side) => {
            const person = (): OverlapPerson | undefined => props.people.get(side.personId);
            const harness = (): OverlapHarness | undefined =>
              side.harness === undefined ? undefined : props.harnesses[side.harness];
            return (
              <li>
                <b>{person()?.name ?? side.personId}</b>
                <span class="ui-aomc__tool">
                  <Show when={harness()?.logo}>
                    <span class="ui-aomc__logo">{harness()?.logo}</span>
                  </Show>
                  <span dir="auto">{harness()?.name ?? side.agentName}</span>
                </span>
              </li>
            );
          }}
        </For>
      </ul>
    </div>
  );
}

interface AgentCardProps {
  agent: AgentEntry;
  index: number;
  total: number;
  width: number;
  narrow: boolean;
  column: number;
  mapHeight: number;
  drawerStyle: (left: number, top: number) => JSX.CSSProperties;
  side: "left" | "right";
}

function AgentCard(props: AgentCardProps) {
  const anchor = (): number =>
    props.mapHeight / 2 + (props.index - (props.total - 1) / 2) * AGENT_ROW;
  const up = (): boolean => anchor() + 150 > props.mapHeight;
  const top = (): number => (up() ? anchor() - 16 : anchor() + 16);
  const left = (): number =>
    props.narrow ? 8 : props.side === "left" ? props.column + 8 : props.width - props.column - 248;
  return (
    <div
      class="ui-aomc__pop"
      data-up={up() ? "" : undefined}
      style={props.drawerStyle(left(), top())}
      role="dialog"
      aria-label={`${props.agent.person.name}’s ${props.agent.agentName}`}
    >
      <div class="ui-aomc__pop-head">
        <span class="ui-aomc__mark" aria-hidden="true">
          {mark(props.agent.key, false, false)}
        </span>
        <span class="ui-aomc__pop-name">
          <b>{props.agent.person.name}</b>
          <span class="ui-aomc__tool">
            <Show when={props.agent.harness?.logo}>
              <span class="ui-aomc__logo">{props.agent.harness?.logo}</span>
            </Show>
            <span dir="auto">{props.agent.harness?.name ?? props.agent.agentName}</span>
          </span>
        </span>
        <span class="ui-aomc__chip" data-severity={severityOf(props.agent.conflicts)}>
          {props.agent.conflicts.length} overlap{props.agent.conflicts.length === 1 ? "" : "s"}
        </span>
      </div>
      <Show when={props.agent.person.note}>
        <p class="ui-aomc__pop-text">{props.agent.person.note}</p>
      </Show>
      <ul class="ui-aomc__pop-list">
        <For each={props.agent.conflicts}>
          {(conflict) => (
            <li>
              <span class="ui-aomc__chip" data-severity={conflict.severity}>
                {conflict.label}
              </span>
              <span dir="auto">{conflict.title}</span>
            </li>
          )}
        </For>
      </ul>
    </div>
  );
}
