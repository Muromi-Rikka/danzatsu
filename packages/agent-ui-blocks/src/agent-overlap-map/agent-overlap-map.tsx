"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-overlap-map/agent-overlap-map.css";
import { Button } from "@danzatsu/agent-ui/button";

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
  logo?: ReactNode;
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

type AgentStyle = CSSProperties & { "--ui-aomc-m": string };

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

function mark(seed: string, full: boolean, animated = true): ReactNode {
  const pattern = markPattern(seed);
  return (
    <>
      {DOT_SLOTS.map(({ slot, delay }) => (
        <i
          key={slot}
          data-on={full || pattern[slot] ? "" : undefined}
          style={animated ? { animationDelay: `${delay}ms` } : undefined}
        />
      ))}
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

export function AgentOverlapMap({
  people,
  conflicts,
  harnesses = NO_HARNESSES,
  selectedConflictId,
  selectedPersonId,
  highlightedConflictId,
  onSelectConflict,
  onSelectPerson,
  onHighlightConflict,
  height,
  title = "Agent overlaps",
  className,
}: AgentOverlapMapProps) {
  const [openConflict, setOpenConflict] = useState<string | null>(null);
  const [openPerson, setOpenPerson] = useState<string | null>(null);
  const [hoverConflict, setHoverConflict] = useState<string | null>(null);
  const [hoverPerson, setHoverPerson] = useState<string | null>(null);
  const [mapWidth, setMapWidth] = useState(0);

  const rootRef = useRef<HTMLElement | null>(null);
  const mapRef = useRef<HTMLDivElement | null>(null);
  const openerRef = useRef<HTMLElement | null>(null);

  const selectedConflict = selectedConflictId === undefined ? openConflict : selectedConflictId;
  const selectedPerson = selectedPersonId === undefined ? openPerson : selectedPersonId;
  const litConflict = highlightedConflictId === undefined ? hoverConflict : highlightedConflictId;

  const personById = useMemo(() => new Map(people.map((entry) => [entry.id, entry])), [people]);

  const shown = useMemo(
    () =>
      conflicts.flatMap((conflict) => {
        const seen = new Set<string>();
        const sides = conflict.sides.filter((side) => {
          if (!personById.has(side.personId)) return false;
          const key = `${side.personId}:${side.agentName}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        return sides.length === 0 ? [] : [{ ...conflict, sides }];
      }),
    [conflicts, personById],
  );

  const agents = useMemo<AgentEntry[]>(() => {
    const out: AgentEntry[] = [];
    for (const person of people) {
      const names = new Set<string>();
      for (const conflict of shown) {
        for (const side of conflict.sides) {
          if (side.personId === person.id) names.add(side.agentName);
        }
      }
      for (const agentName of [...names].toSorted((left, right) => left.localeCompare(right))) {
        const involved = shown.filter((conflict) =>
          conflict.sides.some(
            (side) => side.personId === person.id && side.agentName === agentName,
          ),
        );
        const harnessKey = shown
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
  }, [people, shown, harnesses]);

  const inSync = people.filter(
    (person) =>
      !shown.some((conflict) => conflict.sides.some((side) => side.personId === person.id)),
  );

  useEffect(() => {
    const node = mapRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) setMapWidth(entry.contentRect.width);
    });
    observer.observe(node);
    setMapWidth(node.clientWidth);
    return () => observer.disconnect();
  }, []);

  const pickConflict = (id: string | null): void => {
    if (selectedConflictId === undefined) setOpenConflict(id);
    if (id !== null) {
      if (selectedPersonId === undefined) setOpenPerson(null);
      onSelectPerson?.(null);
    }
    onSelectConflict?.(id);
  };

  const pickPerson = (id: string | null): void => {
    if (selectedPersonId === undefined) setOpenPerson(id);
    if (id !== null) {
      if (selectedConflictId === undefined) setOpenConflict(null);
      onSelectConflict?.(null);
    }
    onSelectPerson?.(id);
  };

  const point = (id: string | null): void => {
    if (highlightedConflictId === undefined) setHoverConflict(id);
    onHighlightConflict?.(id);
  };

  const closeAll = useCallback((): void => {
    if (selectedConflictId === undefined) setOpenConflict(null);
    if (selectedPersonId === undefined) setOpenPerson(null);
    onSelectConflict?.(null);
    onSelectPerson?.(null);
  }, [selectedConflictId, selectedPersonId, onSelectConflict, onSelectPerson]);

  useEffect(() => {
    if (selectedConflict === null && selectedPerson === null) return;
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      closeAll();
      openerRef.current?.focus();
    };
    const onDown = (event: PointerEvent): void => {
      const target = event.target;
      if (target instanceof Node && rootRef.current?.contains(target)) return;
      closeAll();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [selectedConflict, selectedPerson, closeAll, openerRef, rootRef]);

  const width = mapWidth || FALLBACK_WIDTH;
  const narrow = width > 0 && width < 560;
  const half = Math.ceil(agents.length / 2);
  const leftAgents = narrow ? agents : agents.slice(0, half);
  const rightAgents = narrow ? [] : agents.slice(half);
  const columns = Math.max(leftAgents.length, rightAgents.length);
  const badgeCount = shown.length;

  const mapHeight = Math.max(
    height ?? 0,
    badgeCount > 0 ? (badgeCount - 1) * BADGE_ROW + PAD * 2 : 0,
    columns > 0 ? (columns - 1) * AGENT_ROW + PAD * 2 : 0,
  );

  const badgeTop = (index: number): number =>
    mapHeight / 2 + (index - (badgeCount - 1) / 2) * BADGE_ROW;
  const agentTop = (index: number, count: number): number =>
    mapHeight / 2 + (index - (count - 1) / 2) * AGENT_ROW;

  const selectedConflictEntry =
    selectedConflict === null ? undefined : shown.find((entry) => entry.id === selectedConflict);
  const selectedAgent =
    selectedPerson === null
      ? undefined
      : agents.find((entry) => entry.person.id === selectedPerson);

  const near = (agent: AgentEntry): boolean => {
    if (selectedConflictEntry) {
      return selectedConflictEntry.sides.some(
        (side) => side.personId === agent.person.id && side.agentName === agent.agentName,
      );
    }
    if (selectedPerson !== null) return agent.person.id === selectedPerson;
    if (litConflict !== null) {
      const entry = shown.find((conflict) => conflict.id === litConflict);
      return (
        entry?.sides.some(
          (side) => side.personId === agent.person.id && side.agentName === agent.agentName,
        ) ?? false
      );
    }
    if (hoverPerson !== null) return agent.person.id === hoverPerson;
    return false;
  };

  const mapLit = litConflict !== null || hoverPerson !== null;

  const drawerTop = (anchor: number, minHeight: number): { top: number; up: boolean } => {
    const below = anchor + 16;
    const up = below + minHeight > mapHeight;
    return { top: up ? anchor - 16 : below, up };
  };

  /** Keeps a card inside the map's width. */
  const drawerStyle = (left: number, top: number): CSSProperties => ({
    left: `${Math.max(6, Math.min(left, Math.max(6, width - 246)))}px`,
    top: `${top}px`,
    maxWidth: "240px",
  });

  return (
    <section ref={rootRef} className={cn("ui-aomc", className)} aria-label={title}>
      <div className="ui-aomc__head">
        <span className="ui-aomc__title">
          <b>{title}</b>
          <span className="ui-aomc__count">{shown.length}</span>
        </span>
        {shown.length > 0 ? (
          <ul className="ui-aomc__legend" aria-label="Severity">
            <li>
              <i className="ui-aomc__dot" data-severity="high" aria-hidden="true" />
              {SEVERITY_WORD.high}
            </li>
            <li>
              <i className="ui-aomc__dot" data-severity="medium" aria-hidden="true" />
              {SEVERITY_WORD.medium}
            </li>
            <li>
              <i className="ui-aomc__dot" data-severity="low" aria-hidden="true" />
              {SEVERITY_WORD.low}
            </li>
          </ul>
        ) : null}
      </div>

      {shown.length === 0 ? (
        <p className="ui-aomc__empty">No overlaps right now – everyone’s agents are in sync</p>
      ) : (
        <div
          ref={mapRef}
          className="ui-aomc__map"
          data-narrow={narrow ? "" : undefined}
          data-lit={mapLit ? "" : undefined}
          style={{ height: `${mapHeight}px` }}
        >
          <svg
            className="ui-aomc__lines"
            width={width}
            height={mapHeight}
            viewBox={`0 0 ${width} ${mapHeight}`}
            aria-hidden="true"
          >
            {shown.map((conflict, badgeIndex) => {
              const targetY = badgeTop(badgeIndex);
              const targetX = narrow ? width - 8 : width / 2;
              return conflict.sides.map((side) => {
                const agent = agents.find(
                  (entry) =>
                    entry.person.id === side.personId && entry.agentName === side.agentName,
                );
                if (!agent) return null;
                const left = leftAgents.includes(agent);
                const index = left ? leftAgents.indexOf(agent) : rightAgents.indexOf(agent);
                const count = left ? leftAgents.length : rightAgents.length;
                const startY = agentTop(index, count);
                const startX = narrow ? COLUMN : left ? COLUMN : width - COLUMN;
                const reach = targetX - startX;
                const bend = Math.abs(reach) * 0.55;
                const lit = litConflict === conflict.id || hoverPerson === agent.person.id;
                return (
                  <path
                    key={`${conflict.id}:${side.personId}:${side.agentName}`}
                    className="ui-aomc__line"
                    data-severity={conflict.severity}
                    data-lit={lit ? "" : undefined}
                    pathLength={conflict.severity === "low" ? undefined : 1}
                    d={`M${startX} ${startY} C${startX + Math.sign(reach) * bend} ${startY} ${
                      targetX - Math.sign(reach) * bend
                    } ${targetY} ${targetX} ${targetY}`}
                  />
                );
              });
            })}
          </svg>

          {agents.map((agent) => {
            const left = leftAgents.includes(agent);
            const index = left ? leftAgents.indexOf(agent) : rightAgents.indexOf(agent);
            const count = left ? leftAgents.length : rightAgents.length;
            const top = agentTop(index, count);
            const isNear = near(agent);
            const style: AgentStyle = {
              left: `${left ? 0 : width - COLUMN}px`,
              top: `${top}px`,
              width: `${COLUMN}px`,
              "--ui-aomc-m":
                MARK_COLOR[agents.indexOf(agent) % MARK_COLOR.length] ?? "var(--ui-aomc-agent)",
              animationDelay: `${agents.indexOf(agent) * 40}ms`,
            };
            return (
              <Button
                unstyled
                key={agent.key}
                type="button"
                className="ui-aomc__agent"
                data-key={`a:${agent.person.id}${agent.agentName}`}
                data-side={left ? "left" : "right"}
                data-lit={isNear ? "" : undefined}
                data-near={isNear ? "" : undefined}
                aria-expanded={selectedAgent?.key === agent.key}
                aria-label={`${agent.person.name}’s ${agent.agentName}, ${
                  agent.conflicts.length
                } overlap${agent.conflicts.length === 1 ? "" : "s"}`}
                style={style}
                onMouseEnter={() => setHoverPerson(agent.person.id)}
                onMouseLeave={() => setHoverPerson(null)}
                onFocus={() => setHoverPerson(agent.person.id)}
                onBlur={() => setHoverPerson(null)}
                onClick={(event) => {
                  openerRef.current = event.currentTarget;
                  pickPerson(selectedAgent?.key === agent.key ? null : agent.person.id);
                }}
              >
                <span
                  className="ui-aomc__mark"
                  aria-hidden="true"
                  data-busy={isNear ? "" : undefined}
                >
                  {mark(agent.key, false)}
                </span>
                <span className="ui-aomc__who" dir="auto">
                  {firstWord(agent.person.name)}
                </span>
                <span className="ui-aomc__tool">
                  {agent.harness?.logo ? (
                    <span className="ui-aomc__logo">{agent.harness.logo}</span>
                  ) : null}
                  <span dir="auto">{agent.harness?.name ?? agent.agentName}</span>
                </span>
              </Button>
            );
          })}

          {shown.map((conflict, index) => {
            const top = badgeTop(index);
            const lit =
              litConflict === conflict.id ||
              (hoverPerson !== null &&
                conflict.sides.some((side) => side.personId === hoverPerson));
            return (
              <Button
                unstyled
                key={conflict.id}
                type="button"
                className="ui-aomc__badge"
                data-key={`c:${conflict.id}`}
                data-severity={conflict.severity}
                data-end={narrow ? "" : undefined}
                data-lit={lit ? "" : undefined}
                aria-expanded={selectedConflict === conflict.id}
                aria-label={`${conflict.label} – ${conflict.title}`}
                style={{
                  left: narrow ? undefined : `${width / 2}px`,
                  right: narrow ? "0px" : undefined,
                  top: `${top}px`,
                  maxWidth: "180px",
                  animationDelay: `${160 + index * 50}ms`,
                }}
                onMouseEnter={() => point(conflict.id)}
                onMouseLeave={() => point(null)}
                onFocus={() => point(conflict.id)}
                onBlur={() => point(null)}
                onClick={(event) => {
                  openerRef.current = event.currentTarget;
                  pickConflict(selectedConflict === conflict.id ? null : conflict.id);
                }}
              >
                <span dir="auto">{conflict.label}</span>
              </Button>
            );
          })}

          {selectedConflictEntry ? (
            <ConflictCard
              conflict={selectedConflictEntry}
              top={drawerTop(badgeTop(shown.indexOf(selectedConflictEntry)), 150)}
              left={narrow ? width - 248 : width / 2}
              drawerStyle={drawerStyle}
              people={personById}
              harnesses={harnesses}
            />
          ) : null}

          {selectedAgent ? (
            <AgentCard
              agent={selectedAgent}
              index={agents.indexOf(selectedAgent)}
              total={agents.length}
              width={width}
              narrow={narrow}
              column={COLUMN}
              mapHeight={mapHeight}
              drawerStyle={drawerStyle}
              side={leftAgents.includes(selectedAgent) ? "left" : "right"}
            />
          ) : null}
        </div>
      )}

      {inSync.length > 0 ? (
        <p className="ui-aomc__sync">
          <span className="ui-aomc__mark" data-full="" aria-hidden="true">
            {mark("sync", true)}
          </span>
          <span>
            {inSync.map((person) => person.name).join(", ")} {inSync.length === 1 ? "is" : "are"} in
            sync
          </span>
        </p>
      ) : null}
    </section>
  );
}

interface ConflictCardProps {
  conflict: OverlapConflict;
  top: { top: number; up: boolean };
  left: number;
  drawerStyle: (left: number, top: number) => CSSProperties;
  people: Map<string, OverlapPerson>;
  harnesses: Record<string, OverlapHarness>;
}

function ConflictCard({ conflict, top, left, drawerStyle, people, harnesses }: ConflictCardProps) {
  return (
    <div
      className="ui-aomc__pop"
      data-up={top.up ? "" : undefined}
      style={drawerStyle(left, top.top)}
      role="dialog"
      aria-label={`${conflict.label} details`}
    >
      <div className="ui-aomc__pop-head">
        <span className="ui-aomc__chip" data-severity={conflict.severity}>
          {conflict.label}
        </span>
        <span className="ui-aomc__pop-sev">{SEVERITY_WORD[conflict.severity]}</span>
      </div>
      <p className="ui-aomc__pop-text ui-aomc__pop-text--ink">{conflict.title}</p>
      <ul className="ui-aomc__pop-list ui-aomc__pop-list--agents">
        {conflict.sides.map((side) => {
          const person = people.get(side.personId);
          const harness = side.harness === undefined ? undefined : harnesses[side.harness];
          return (
            <li key={`${side.personId}:${side.agentName}`}>
              <b>{person?.name ?? side.personId}</b>
              <span className="ui-aomc__tool">
                {harness?.logo ? <span className="ui-aomc__logo">{harness.logo}</span> : null}
                <span dir="auto">{harness?.name ?? side.agentName}</span>
              </span>
            </li>
          );
        })}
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
  drawerStyle: (left: number, top: number) => CSSProperties;
  side: "left" | "right";
}

function AgentCard({
  agent,
  index,
  total,
  width,
  narrow,
  column,
  mapHeight,
  drawerStyle,
  side,
}: AgentCardProps) {
  const anchor = mapHeight / 2 + (index - (total - 1) / 2) * AGENT_ROW;
  const up = anchor + 150 > mapHeight;
  const top = up ? anchor - 16 : anchor + 16;
  const left = narrow ? 8 : side === "left" ? column + 8 : width - column - 248;
  return (
    <div
      className="ui-aomc__pop"
      data-up={up ? "" : undefined}
      style={drawerStyle(left, top)}
      role="dialog"
      aria-label={`${agent.person.name}’s ${agent.agentName}`}
    >
      <div className="ui-aomc__pop-head">
        <span className="ui-aomc__mark" aria-hidden="true">
          {mark(agent.key, false, false)}
        </span>
        <span className="ui-aomc__pop-name">
          <b>{agent.person.name}</b>
          <span className="ui-aomc__tool">
            {agent.harness?.logo ? (
              <span className="ui-aomc__logo">{agent.harness.logo}</span>
            ) : null}
            <span dir="auto">{agent.harness?.name ?? agent.agentName}</span>
          </span>
        </span>
        <span className="ui-aomc__chip" data-severity={severityOf(agent.conflicts)}>
          {agent.conflicts.length} overlap{agent.conflicts.length === 1 ? "" : "s"}
        </span>
      </div>
      {agent.person.note ? <p className="ui-aomc__pop-text">{agent.person.note}</p> : null}
      <ul className="ui-aomc__pop-list">
        {agent.conflicts.map((conflict) => (
          <li key={conflict.id}>
            <span className="ui-aomc__chip" data-severity={conflict.severity}>
              {conflict.label}
            </span>
            <span dir="auto">{conflict.title}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
