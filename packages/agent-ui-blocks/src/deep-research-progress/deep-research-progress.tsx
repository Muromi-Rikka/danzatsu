"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/deep-research-progress/deep-research-progress.css";
import { Button } from "@danzatsu/agent-ui/button";

export type ResearchSourceStatus = "queued" | "reading" | "read" | "failed" | "skipped";
export type ResearchSectionStatus = "queued" | "writing" | "done";

export interface ResearchSource {
  id: string;
  title: string;
  domain: string;
  logo?: ReactNode;
  full?: string | boolean;
  color?: string;
  status: ResearchSourceStatus;
  quote?: string;
  mark?: string;
  sections?: string[];
}

export interface ResearchSection {
  id: string;
  title: string;
  status: ResearchSectionStatus;
  summary?: string;
  words?: number;
  cites?: string[];
  deeper?: boolean;
}

export interface DeepResearchProgressProps {
  question: string;
  sources: ResearchSource[];
  sections: ResearchSection[];
  agent?: { id: string; name: string; model?: string; logo?: ReactNode };
  elapsed?: number;
  status?: "running" | "done" | "stopped";
  onStop?: () => void;
  onDeeper?: (sectionId: string) => void;
  onOpen?: () => void;
  rows?: number;
  className?: string;
}

function countOf(value: number): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
}

function groupOf(value: number): string {
  return Math.round(value).toLocaleString("en-US");
}

function compactOf(value: number): string {
  return value >= 10000
    ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(
        value,
      )
    : groupOf(value);
}

/** How long the light running along the wire is, in pixels. */
const LIGHT = 26;
/** The rounded corners of the wire. */
const BEND = 12;
/** One source row is 36px tall; the list never shows fewer than `rows` of them. */
const ROW = 36;

function clockOf(seconds: number): string {
  const whole = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(whole / 60);
  return `${minutes}:${String(whole % 60).padStart(2, "0")}`;
}

function summaryOf(section: ResearchSection): string {
  if (section.summary) return section.summary;
  if (section.status === "queued") return "Waiting for sources";
  if (section.status === "writing") return "Writing…";
  return "";
}

function drawerFootOf(source: ResearchSource): string {
  if (source.status === "skipped") return "Skipped – not relevant";
  if (source.status === "reading") return "Reading now";
  return "Not cited yet";
}

/** The same 3×3 pixel glyph for an id, lit in a diagonal wave. */
function glyphOf(id: string): boolean[] {
  let hash = 0x811c9dc5;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.codePointAt(index) ?? 0;
    hash = Math.imul(hash, 0x01000193);
  }
  hash >>>= 0;
  return Array.from({ length: 9 }, (_, cell) => ((hash >> cell) & 1) === 1);
}

const CELLS = Array.from({ length: 9 }, (_, cell) => ({
  id: `cell-${cell}`,
  delay: (Math.floor(cell / 3) + (cell % 3)) * 120,
}));

function Mark({ id, busy }: { id: string; busy: boolean }): ReactElement {
  const bits = glyphOf(id);
  return (
    <span className="ui-rshc__mark" data-busy={busy ? "" : undefined} aria-hidden="true">
      {CELLS.map((cell, index) => (
        <i
          key={cell.id}
          data-on={bits[index] ? "" : undefined}
          style={{ animationDelay: `${cell.delay}ms` }}
        />
      ))}
    </span>
  );
}

function Check({ size = 10 }: { size?: number }): ReactElement {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="3"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

function Tile({ source, small }: { source: ResearchSource; small?: boolean }): ReactElement {
  const tint = !source.logo && source.color ? source.color : "";
  return (
    <span
      className="ui-rshc__tile"
      data-small={small ? "" : undefined}
      data-full={source.full ? "" : undefined}
      data-tint={tint ? "" : undefined}
      style={tint ? { background: tint } : undefined}
      aria-hidden="true"
    >
      {source.logo ?? (
        <span className="ui-rshc__letter">{source.domain.slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  );
}

function Quoted({ text, mark }: { text: string; mark?: string }): ReactElement {
  const at = mark ? text.indexOf(mark) : -1;
  if (!mark || at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark>{mark}</mark>
      {text.slice(at + mark.length)}
    </>
  );
}

/** Straight across, up or down at the middle, with rounded corners. */
function wirePath(x0: number, y0: number, x1: number, y1: number): string {
  const across = Math.abs(x1 - x0);
  const down = y1 >= y0 ? 1 : -1;
  const radius = Math.min(BEND, across / 2, Math.abs(y1 - y0) || BEND);
  if (Math.abs(y1 - y0) < 1) return `M ${x0} ${y0} L ${x1} ${y1}`;
  const mid = (x0 + x1) / 2;
  return [
    `M ${x0} ${y0}`,
    `L ${mid - radius} ${y0}`,
    `Q ${mid} ${y0} ${mid} ${y0 + down * radius}`,
    `L ${mid} ${y1 - down * radius}`,
    `Q ${mid} ${y1} ${mid + radius} ${y1}`,
    `L ${x1} ${y1}`,
  ].join(" ");
}

interface Wires {
  d: string;
  length: number;
  width: number;
  height: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const NO_WIRES: Wires = { d: "", length: 0, width: 0, height: 0, x0: 0, y0: 0, x1: 0, y1: 0 };

function pathLength(d: string): number {
  const probe = document.createElementNS("http://www.w3.org/2000/svg", "path");
  probe.setAttribute("d", d);
  return typeof probe.getTotalLength === "function" ? probe.getTotalLength() : 0;
}

/* oxlint-disable jsx-a11y/no-noninteractive-element-to-interactive-role -- the source list is a listbox of options */
export function DeepResearchProgress({
  question,
  sources,
  sections,
  agent,
  elapsed = 0,
  status = "running",
  onStop,
  onDeeper,
  onOpen,
  rows = 4,
  className,
}: DeepResearchProgressProps) {
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [wires, setWires] = useState<Wires>(NO_WIRES);
  const bodyRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const lightRef = useRef<SVGPathElement>(null);

  const reading = sources.find((entry) => entry.status === "reading");
  const read = sources.filter((entry) => entry.status === "read").length;
  const citations = sections.reduce((total, section) => total + (section.cites?.length ?? 0), 0);
  const words = sections.reduce((total, section) => total + (section.words ?? 0), 0);
  const written = sections.filter((section) => section.status === "done").length;
  const writing = sections.find((section) => section.status === "writing");
  const percent = sections.length ? Math.round((written / sections.length) * 100) : 0;

  // The wire leaves the source the agent reads and lands on the first section it feeds.
  useEffect(() => {
    const body = bodyRef.current;
    if (!body) return undefined;
    const measure = () => {
      const width = Math.ceil(body.clientWidth);
      const height = Math.ceil(body.clientHeight);
      const stacked = getComputedStyle(body).getPropertyValue("--ui-rshc-stacked").trim() === "1";
      const source =
        sources.find((entry) => entry.status === "reading") ??
        [...sources].toReversed().find((entry) => entry.status === "read");
      let next: Wires = { ...NO_WIRES, width, height };
      if (!stacked && source && width > 0) {
        const feeds =
          source.sections ??
          sections
            .filter((section) => section.cites?.includes(source.id))
            .map((section) => section.id);
        const target =
          sections.find((section) => section.status !== "done" && feeds.includes(section.id)) ??
          sections.find((section) => section.status !== "done");
        const row = [...body.querySelectorAll<HTMLElement>(".ui-rshc__src")].find(
          (item) => item.dataset.id === source.id,
        );
        const section = target
          ? [...body.querySelectorAll<HTMLElement>(".ui-rshc__sec")].find(
              (item) => item.dataset.sec === target.id,
            )
          : undefined;
        if (row && section) {
          const box = body.getBoundingClientRect();
          const from = row.getBoundingClientRect();
          const to = section.getBoundingClientRect();
          const x0 = Number((from.right - box.left + 4).toFixed(2));
          const y0 = Number((from.top + from.height / 2 - box.top).toFixed(2));
          const x1 = Number((to.left - box.left - 6).toFixed(2));
          const y1 = Number((to.top + to.height / 2 - box.top).toFixed(2));
          if (x1 - x0 > 8 && from.height > 0) {
            const d = wirePath(x0, y0, x1, y1);
            next = { d, length: pathLength(d), width, height, x0, y0, x1, y1 };
          }
        }
      }
      setWires((current) =>
        current.d === next.d &&
        current.length === next.length &&
        current.width === next.width &&
        current.height === next.height
          ? current
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(body);
    const frame = requestAnimationFrame(measure);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [sources, sections]);

  // The light runs along the wire while the agent works.
  useEffect(() => {
    const path = lightRef.current;
    if (!path || !wires.length || status !== "running") return undefined;
    if (typeof path.animate !== "function") return undefined;
    if (
      typeof matchMedia === "function" &&
      matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return undefined;
    }
    const animation = path.animate(
      [{ strokeDashoffset: "0" }, { strokeDashoffset: `${-(wires.length + LIGHT)}` }],
      {
        duration: Math.max(1200, (wires.length + LIGHT) * 9),
        iterations: Infinity,
        easing: "linear",
      },
    );
    return () => animation.cancel();
  }, [wires, status]);

  // Keep the source being read in view.
  const readingId = reading?.id;
  useEffect(() => {
    const list = listRef.current;
    if (!list || !readingId) return;
    const row = [...list.querySelectorAll<HTMLElement>(".ui-rshc__src")].find(
      (item) => item.dataset.id === readingId,
    );
    row?.scrollIntoView?.({ block: "nearest" });
  }, [readingId]);

  // The list fades its foot out while there is more below it.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    const check = () =>
      setMore(list.scrollHeight - list.clientHeight - list.scrollTop > 1 && list.clientHeight > 0);
    check();
    const observer = new ResizeObserver(check);
    observer.observe(list);
    list.addEventListener("scroll", check, { passive: true });
    return () => {
      observer.disconnect();
      list.removeEventListener("scroll", check);
    };
  }, []);

  const moveTo = (index: number) => {
    const count = sources.length;
    if (!count) return;
    const next = Math.min(count - 1, Math.max(0, index));
    setActive(next);
    listRef.current?.querySelectorAll<HTMLElement>(".ui-rshc__src")[next]?.focus();
  };

  const onListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
    if (event.defaultPrevented) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveTo(active + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveTo(active - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      moveTo(sources.length - 1);
    } else if (event.key === "Escape") {
      setOpen(null);
      setHover(null);
    } else if (event.key === "Enter" || event.key === " ") {
      const entry = sources[active];
      if (!entry) return;
      event.preventDefault();
      setOpen((current) => (current === entry.id ? null : entry.id));
    }
  };

  const announcement =
    status === "done"
      ? `Report ready – ${sections.length} sections, ${groupOf(words)} words, ${read} sources`
      : status === "stopped"
        ? "Research stopped"
        : writing
          ? `Writing ${writing.title}`
          : reading
            ? `Reading ${reading.title}`
            : "Searching";

  const footStyle: CSSProperties = { minHeight: `${rows * ROW + 4}px` };

  return (
    <section
      className={cn("ui-rshc", className)}
      aria-label={`Deep research: ${question}`}
      data-status={status}
    >
      <header className="ui-rshc__head">
        {agent ? (
          <span className="ui-rshc__agent">
            <Mark id={agent.id} busy={status === "running"} />
            <span className="ui-rshc__agent-name" dir="auto">
              {agent.name}
            </span>
            {agent.model ? (
              <span className="ui-rshc__model">
                {agent.logo ? <span className="ui-rshc__model-logo">{agent.logo}</span> : null}
                <span dir="auto">{agent.model}</span>
              </span>
            ) : null}
          </span>
        ) : null}
        <span className="ui-rshc__state" data-status={status}>
          {status === "done" ? "Ready" : status === "stopped" ? "Stopped" : clockOf(elapsed)}
        </span>
        {status === "running" && onStop ? (
          <Button
            unstyled
            type="button"
            className="ui-rshc__btn"
            style={{ colorScheme: "light" }}
            onClick={() => onStop()}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="5" y="5" width="14" height="14" rx="3.5" />
            </svg>
            Stop
          </Button>
        ) : null}
      </header>
      <div className="ui-rshc__body" ref={bodyRef}>
        <svg
          className="ui-rshc__wires"
          width={wires.width}
          height={wires.height}
          viewBox={`0 0 ${wires.width} ${wires.height}`}
          aria-hidden="true"
        >
          {wires.d ? (
            <>
              <path className="ui-rshc__wire" d={wires.d} />
              <circle className="ui-rshc__port" cx={wires.x0} cy={wires.y0} r="3.25" />
              <circle className="ui-rshc__port" cx={wires.x1} cy={wires.y1} r="3.25" />
              <g className="ui-rshc__light">
                <path
                  ref={lightRef}
                  d={wires.d}
                  style={{ strokeDasharray: `${LIGHT} ${Math.max(1, wires.length)}` }}
                />
              </g>
            </>
          ) : null}
        </svg>
        <div className="ui-rshc__col ui-rshc__col--src">
          <div className="ui-rshc__col-head">
            <span>Sources</span>
            {reading ? (
              <span className="ui-rshc__now" aria-hidden="true">
                Reading
              </span>
            ) : null}
          </div>
          {sources.length === 0 ? (
            <div className="ui-rshc__empty">
              {status === "running" ? "Searching the web…" : "No sources"}
            </div>
          ) : null}
          <ul
            className="ui-rshc__srcs"
            role="listbox"
            aria-label="Sources"
            data-more={more ? "" : undefined}
            style={footStyle}
            ref={listRef}
            onKeyDown={onListKeyDown}
          >
            {sources.map((entry, index) => {
              const shown = hover === entry.id || open === entry.id;
              const feeds =
                entry.sections ??
                sections
                  .filter((section) => section.cites?.includes(entry.id))
                  .map((section) => section.id);
              return (
                <li
                  key={entry.id}
                  data-id={entry.id}
                  role="option"
                  aria-selected={open === entry.id}
                  aria-label={`${entry.title}, ${entry.domain}, ${entry.status}`}
                  tabIndex={index === active ? 0 : -1}
                  className="ui-rshc__src"
                  data-status={entry.status}
                  data-open={shown ? "" : undefined}
                  onClick={() => setOpen((current) => (current === entry.id ? null : entry.id))}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" && event.key !== " ") return;
                    event.preventDefault();
                    setOpen((current) => (current === entry.id ? null : entry.id));
                  }}
                  onPointerEnter={() => setHover(entry.id)}
                  onPointerLeave={() =>
                    setHover((current) => (current === entry.id ? null : current))
                  }
                  onFocus={() => {
                    setActive(index);
                    setHover(entry.id);
                  }}
                  onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) {
                      setHover((current) => (current === entry.id ? null : current));
                    }
                  }}
                >
                  <Tile source={entry} />
                  <span className="ui-rshc__src-text">
                    <span className="ui-rshc__src-title" dir="auto">
                      {entry.title}
                    </span>
                    <span className="ui-rshc__src-domain" dir="auto">
                      {entry.domain}
                    </span>
                  </span>
                  <span className="ui-rshc__src-state" aria-hidden="true">
                    {entry.status === "read" ? (
                      <Check />
                    ) : entry.status === "reading" && status === "running" ? (
                      <span className="ui-rshc__spin" />
                    ) : entry.status === "skipped" ? (
                      "Skipped"
                    ) : null}
                  </span>
                  {shown ? (
                    <span className="ui-rshc__pop">
                      <span className="ui-rshc__pop-head">
                        <Tile source={entry} />
                        <span className="ui-rshc__pop-who">
                          <b dir="auto">{entry.title}</b>
                          <span dir="auto">{entry.domain}</span>
                        </span>
                      </span>
                      {entry.quote ? (
                        <span className="ui-rshc__quote">
                          <Quoted text={entry.quote} mark={entry.mark} />
                        </span>
                      ) : null}
                      <span className="ui-rshc__pop-foot">
                        {feeds.length ? (
                          <>
                            <span>Cited in</span>
                            {feeds.map((id) => {
                              const cited = sections.find((section) => section.id === id);
                              if (!cited) return null;
                              return (
                                <span className="ui-rshc__chip" key={id} dir="auto">
                                  {cited.title}
                                </span>
                              );
                            })}
                          </>
                        ) : (
                          <span>{drawerFootOf(entry)}</span>
                        )}
                      </span>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>
        <div className="ui-rshc__col ui-rshc__col--rep">
          <div className="ui-rshc__col-head">
            <span className="ui-rshc__doc">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3.5 10C3.5 6.22876 3.5 4.34315 4.7448 3.17157C5.98959 2 7.99306 2 12 2H12.7727C16.0339 2 17.6645 2 18.7969 2.79784C19.1214 3.02643 19.4094 3.29752 19.6523 3.60289C20.5 4.66867 20.5 6.20336 20.5 9.27273V11.8182C20.5 14.7814 20.5 16.2629 20.0311 17.4462C19.2772 19.3486 17.6829 20.8491 15.6616 21.5586C14.4044 22 12.8302 22 9.68182 22C7.88275 22 6.98322 22 6.26478 21.7478C5.10979 21.3424 4.19875 20.4849 3.76796 19.3979C3.5 18.7217 3.5 17.8751 3.5 16.1818V10Z" />
                <path d="M8 7H16M8 11.5H16M8 16H12" />
              </svg>
              Report
            </span>
          </div>
          {sections.length === 0 ? (
            <p className="ui-rshc__empty">
              {status === "running" ? "The outline comes once it has searched" : "No sections"}
            </p>
          ) : null}
          <ol className="ui-rshc__secs">
            {sections.map((section, index) => (
              <li
                key={section.id}
                data-sec={section.id}
                className="ui-rshc__sec"
                data-status={section.status}
                data-now={section.status === "writing" ? "" : undefined}
              >
                <span className="ui-rshc__sec-icon" aria-hidden="true">
                  {section.status === "done" ? (
                    <Check size={16} />
                  ) : section.status === "writing" ? (
                    <span className="ui-rshc__spin" />
                  ) : (
                    <span className="ui-rshc__dash" />
                  )}
                </span>
                <span className="ui-rshc__sec-text">
                  <span className="ui-rshc__sec-title">
                    <span className="ui-rshc__sec-n">{index + 1}</span>
                    <span dir="auto" data-shine={section.status === "writing" ? "" : undefined}>
                      {section.title}
                    </span>
                    {section.deeper ? <span className="ui-rshc__tag">Deeper</span> : null}
                    <span className="ui-rshc__words">
                      {countOf(section.words ?? 0)
                        ? `${compactOf(countOf(section.words ?? 0))} words`
                        : ""}
                    </span>
                    {onDeeper &&
                    status === "running" &&
                    section.status !== "done" &&
                    !section.deeper ? (
                      <Button
                        unstyled
                        type="button"
                        className="ui-rshc__deeper"
                        aria-label={`Dig deeper into ${section.title}`}
                        title="Dig deeper"
                        onClick={() => onDeeper(section.id)}
                      >
                        <svg
                          width="13"
                          height="13"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <path d="M17.5 17.5L22 22" />
                          <path d="M20 11C20 6.02944 15.9706 2 11 2C6.02944 2 2 6.02944 2 11C2 15.9706 6.02944 20 11 20C15.9706 20 20 15.9706 20 11Z" />
                          <path d="M11 7.5V14.5M7.5 11H14.5" />
                        </svg>
                      </Button>
                    ) : null}
                  </span>
                  <span className="ui-rshc__sec-line">
                    <span className="ui-rshc__sec-sum" dir="auto">
                      {summaryOf(section)}
                    </span>
                    {section.cites?.length ? (
                      <span
                        className="ui-rshc__cites"
                        aria-label={`${section.cites.length} citations`}
                      >
                        {section.cites.slice(0, 3).map((id) => {
                          const cited = sources.find((source) => source.id === id);
                          if (!cited) return null;
                          return (
                            <span className="ui-rshc__cite" key={id}>
                              <Tile source={cited} small />
                            </span>
                          );
                        })}
                        {section.cites.length > 3 ? (
                          <span className="ui-rshc__more">{`+${section.cites.length - 3}`}</span>
                        ) : null}
                      </span>
                    ) : null}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <footer className="ui-rshc__foot">
        <div className="ui-rshc__stats">
          <div className="ui-rshc__stat">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="ui-rshc__stat-icon"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M8 12C8 18 12 22 12 22C12 22 16 18 16 12C16 6 12 2 12 2C12 2 8 6 8 12Z" />
              <path d="M21 15H3" />
              <path d="M21 9H3" />
            </svg>
            <span>Sources</span>
            <b>
              {read}
              <i> / {sources.filter((entry) => entry.status !== "skipped").length}</i>
            </b>
          </div>
          <div className="ui-rshc__stat">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="ui-rshc__stat-icon"
            >
              <path d="M14 16C14 14.1144 14 13.1716 14.5858 12.5858C15.1716 12 16.1144 12 18 12C19.8856 12 20.8284 12 21.4142 12.5858C22 13.1716 22 14.1144 22 16C22 17.8856 22 18.8284 21.4142 19.4142C20.8284 20 19.8856 20 18 20C16.1144 20 15.1716 20 14.5858 19.4142C14 18.8284 14 17.8856 14 16Z" />
              <path d="M14 16V11.8626C14 8.19569 16.5157 5.08584 20 4" />
              <path d="M2 16C2 14.1144 2 13.1716 2.58579 12.5858C3.17157 12 4.11438 12 6 12C7.88562 12 8.82843 12 9.41421 12.5858C10 13.1716 10 14.1144 10 16C10 17.8856 10 18.8284 9.41421 19.4142C8.82843 20 7.88562 20 6 20C4.11438 20 3.17157 20 2.58579 19.4142C2 18.8284 2 17.8856 2 16Z" />
              <path d="M2 16V11.8626C2 8.19569 4.51571 5.08584 8 4" />
            </svg>
            <span>Citations</span>
            <b>{groupOf(citations)}</b>
          </div>
          <div className="ui-rshc__stat">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              className="ui-rshc__stat-icon"
            >
              <path d="M3 6H21" />
              <path d="M3 10H15" />
              <path d="M3 14H21" />
              <path d="M3 18H11" />
            </svg>
            <span>Words</span>
            <b>{compactOf(words)}</b>
          </div>
        </div>
        {status === "done" && onOpen ? (
          <Button
            unstyled
            type="button"
            className="ui-rshc__btn ui-rshc__btn--primary"
            style={{ colorScheme: "light" }}
            onClick={() => onOpen()}
          >
            Open report
          </Button>
        ) : (
          <div
            className="ui-rshc__stat ui-rshc__stat--ring"
            aria-label={`${written} of ${sections.length} sections written`}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              aria-hidden="true"
              className="ui-rshc__ring"
            >
              <circle cx="8" cy="8" r="6" />
              <circle
                cx="8"
                cy="8"
                r="6"
                pathLength={100}
                data-fill=""
                style={{ strokeDasharray: `${percent}, 100` }}
              />
            </svg>
            <b>
              {written}/{sections.length}
            </b>
            <span>sections</span>
          </div>
        )}
      </footer>
      <span className="ui-rshc__sr" aria-live="polite">
        {announcement}
      </span>
    </section>
  );
}
