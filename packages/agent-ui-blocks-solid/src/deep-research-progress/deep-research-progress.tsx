/* oxlint-disable jsx-a11y/no-noninteractive-element-to-interactive-role typescript/no-unsafe-type-assertion */

import { For, Show, createEffect, createMemo, createSignal, onSettled } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/deep-research-progress/deep-research-progress.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export type ResearchSourceStatus = "queued" | "reading" | "read" | "failed" | "skipped";
export type ResearchSectionStatus = "queued" | "writing" | "done";

export interface ResearchSource {
  id: string;
  title: string;
  domain: string;
  logo?: JSX.Element;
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
  agent?: { id: string; name: string; model?: string; logo?: JSX.Element };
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

function Mark(props: { id: string; busy: boolean }): JSX.Element {
  const bits = () => glyphOf(props.id);
  return (
    <span class="ui-rshc__mark" data-busy={props.busy ? "" : undefined} aria-hidden="true">
      <For each={CELLS}>
        {(cell, index) => (
          <i
            data-on={bits()[index()] ? "" : undefined}
            style={{ "animation-delay": `${cell.delay}ms` }}
          />
        )}
      </For>
    </span>
  );
}

function Check(props: { size?: number }): JSX.Element {
  const size = (): number => (props.size === undefined ? 10 : props.size);
  return (
    <svg
      width={size()}
      height={size()}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="3"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M5 13l4 4L19 7" />
    </svg>
  );
}

function Tile(props: { source: ResearchSource; small?: boolean }): JSX.Element {
  const tint = (): string => (!props.source.logo && props.source.color ? props.source.color : "");
  return (
    <span
      class="ui-rshc__tile"
      data-small={props.small ? "" : undefined}
      data-full={props.source.full ? "" : undefined}
      data-tint={tint() ? "" : undefined}
      style={tint() ? { background: tint() } : undefined}
      aria-hidden="true"
    >
      {props.source.logo ?? (
        <span class="ui-rshc__letter">{props.source.domain.slice(0, 1).toUpperCase()}</span>
      )}
    </span>
  );
}

function Quoted(props: { text: string; mark?: string }): JSX.Element {
  const at = (): number => (props.mark ? props.text.indexOf(props.mark) : -1);
  return (
    <>
      {!props.mark || at() < 0 ? (
        props.text
      ) : (
        <>
          {props.text.slice(0, at())}
          <mark>{props.mark}</mark>
          {props.text.slice(at() + props.mark.length)}
        </>
      )}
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

export function DeepResearchProgress(props: DeepResearchProgressProps): JSX.Element {
  const [active, setActive] = createSignal(0);
  const [open, setOpen] = createSignal<string | null>(null);
  const [hover, setHover] = createSignal<string | null>(null);
  const [more, setMore] = createSignal(false);
  const [wires, setWires] = createSignal<Wires>(NO_WIRES);

  let body: HTMLDivElement | undefined;
  let list: HTMLUListElement | undefined;
  let light: SVGPathElement | undefined;

  const status = (): "running" | "done" | "stopped" =>
    props.status === undefined ? "running" : props.status;
  const elapsed = (): number => (props.elapsed === undefined ? 0 : props.elapsed);
  const rows = (): number => (props.rows === undefined ? 4 : props.rows);

  const reading = (): ResearchSource | undefined =>
    props.sources.find((entry) => entry.status === "reading");
  const read = createMemo(() => props.sources.filter((entry) => entry.status === "read").length);
  const citations = createMemo(() =>
    props.sections.reduce((total, section) => total + (section.cites?.length ?? 0), 0),
  );
  const words = createMemo(() =>
    props.sections.reduce((total, section) => total + (section.words ?? 0), 0),
  );
  const written = createMemo(
    () => props.sections.filter((section) => section.status === "done").length,
  );
  const writing = createMemo(() => props.sections.find((section) => section.status === "writing"));
  const percent = createMemo(() =>
    props.sections.length ? Math.round((written() / props.sections.length) * 100) : 0,
  );

  // The wire leaves the source the agent reads and lands on the first section it feeds.
  createEffect(
    () => [props.sources, props.sections] as const,
    ([sources, sections]) => {
      const element = body;
      if (!element) return undefined;
      const measure = (): void => {
        const width = Math.ceil(element.clientWidth);
        const height = Math.ceil(element.clientHeight);
        const stacked =
          getComputedStyle(element).getPropertyValue("--ui-rshc-stacked").trim() === "1";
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
          const row = [...element.querySelectorAll<HTMLElement>(".ui-rshc__src")].find(
            (item) => item.dataset.id === source.id,
          );
          const section = target
            ? [...element.querySelectorAll<HTMLElement>(".ui-rshc__sec")].find(
                (item) => item.dataset.sec === target.id,
              )
            : undefined;
          if (row && section) {
            const box = element.getBoundingClientRect();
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
      observer.observe(element);
      const frame = requestAnimationFrame(measure);
      return () => {
        observer.disconnect();
        cancelAnimationFrame(frame);
      };
    },
  );

  // The light runs along the wire while the agent works.
  createEffect(
    () => [wires(), status()] as const,
    ([current, state]) => {
      const path = light;
      if (!path || !current.length || state !== "running") return undefined;
      if (typeof path.animate !== "function") return undefined;
      if (
        typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return undefined;
      }
      const animation = path.animate(
        [{ strokeDashoffset: "0" }, { strokeDashoffset: `${-(current.length + LIGHT)}` }],
        {
          duration: Math.max(1200, (current.length + LIGHT) * 9),
          iterations: Infinity,
          easing: "linear",
        },
      );
      return () => animation.cancel();
    },
  );

  // Keep the source being read in view.
  createEffect(
    () => reading()?.id,
    (readingId) => {
      const element = list;
      if (!element || !readingId) return;
      const row = [...element.querySelectorAll<HTMLElement>(".ui-rshc__src")].find(
        (item) => item.dataset.id === readingId,
      );
      row?.scrollIntoView?.({ block: "nearest" });
    },
  );

  // The list fades its foot out while there is more below it.
  onSettled(() => {
    const element = list;
    if (!element) return undefined;
    const check = (): void => {
      setMore(
        element.scrollHeight - element.clientHeight - element.scrollTop > 1 &&
          element.clientHeight > 0,
      );
    };
    check();
    const observer = new ResizeObserver(check);
    observer.observe(element);
    element.addEventListener("scroll", check, { passive: true });
    return () => {
      observer.disconnect();
      element.removeEventListener("scroll", check);
    };
  });

  const moveTo = (index: number) => {
    const count = props.sources.length;
    if (!count) return;
    const next = Math.min(count - 1, Math.max(0, index));
    setActive(() => next);
    list?.querySelectorAll<HTMLElement>(".ui-rshc__src")[next]?.focus();
  };

  const onListKeyDown = (event: KeyboardEvent & { currentTarget: HTMLUListElement }) => {
    if (event.defaultPrevented) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveTo(active() + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveTo(active() - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      moveTo(0);
    } else if (event.key === "End") {
      event.preventDefault();
      moveTo(props.sources.length - 1);
    } else if (event.key === "Escape") {
      setOpen(null);
      setHover(null);
    } else if (event.key === "Enter" || event.key === " ") {
      const entry = props.sources[active()];
      if (!entry) return;
      event.preventDefault();
      setOpen((current) => (current === entry.id ? null : entry.id));
    }
  };

  const announcement = (): string =>
    status() === "done"
      ? `Report ready – ${props.sections.length} sections, ${groupOf(words())} words, ${read()} sources`
      : status() === "stopped"
        ? "Research stopped"
        : writing()
          ? `Writing ${writing()!.title}`
          : reading()
            ? `Reading ${reading()!.title}`
            : "Searching";

  const footStyle = () => ({ "min-height": `${rows() * ROW + 4}px` });

  return (
    <section
      class={cn("ui-rshc", props.className)}
      aria-label={`Deep research: ${props.question}`}
      data-status={status()}
    >
      <header class="ui-rshc__head">
        {props.agent ? (
          <span class="ui-rshc__agent">
            <Mark id={props.agent.id} busy={status() === "running"} />
            <span class="ui-rshc__agent-name" dir="auto">
              {props.agent.name}
            </span>
            {props.agent.model ? (
              <span class="ui-rshc__model">
                {props.agent.logo ? (
                  <span class="ui-rshc__model-logo">{props.agent.logo}</span>
                ) : null}
                <span dir="auto">{props.agent.model}</span>
              </span>
            ) : null}
          </span>
        ) : null}
        <span class="ui-rshc__state" data-status={status()}>
          {status() === "done" ? "Ready" : status() === "stopped" ? "Stopped" : clockOf(elapsed())}
        </span>
        {status() === "running" && props.onStop ? (
          <Button
            unstyled
            type="button"
            class="ui-rshc__btn"
            style={{ "color-scheme": "light" }}
            onClick={() => props.onStop?.()}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <rect x="5" y="5" width="14" height="14" rx="3.5" />
            </svg>
            Stop
          </Button>
        ) : null}
      </header>
      <div
        class="ui-rshc__body"
        ref={(element) => {
          body = element;
        }}
      >
        <svg
          class="ui-rshc__wires"
          width={wires().width}
          height={wires().height}
          viewBox={`0 0 ${wires().width} ${wires().height}`}
          aria-hidden="true"
        >
          {wires().d ? (
            <>
              <path class="ui-rshc__wire" d={wires().d} />
              <circle class="ui-rshc__port" cx={wires().x0} cy={wires().y0} r="3.25" />
              <circle class="ui-rshc__port" cx={wires().x1} cy={wires().y1} r="3.25" />
              <g class="ui-rshc__light">
                <path
                  ref={(element) => {
                    light = element;
                  }}
                  d={wires().d}
                  style={{ "stroke-dasharray": `${LIGHT} ${Math.max(1, wires().length)}` }}
                />
              </g>
            </>
          ) : null}
        </svg>
        <div class="ui-rshc__col ui-rshc__col--src">
          <div class="ui-rshc__col-head">
            <span>Sources</span>
            {reading() ? (
              <span class="ui-rshc__now" aria-hidden="true">
                Reading
              </span>
            ) : null}
          </div>
          {props.sources.length === 0 ? (
            <div class="ui-rshc__empty">
              {status() === "running" ? "Searching the web…" : "No sources"}
            </div>
          ) : null}
          <ul
            class="ui-rshc__srcs"
            role="listbox"
            aria-label="Sources"
            data-more={more() ? "" : undefined}
            style={footStyle()}
            ref={(element) => {
              list = element;
            }}
            onKeyDown={onListKeyDown}
          >
            <For each={props.sources} keyed={(entry) => entry.id}>
              {(entry, index) => {
                const shown = (): boolean => hover() === entry().id || open() === entry().id;
                const feeds = (): string[] =>
                  entry().sections ??
                  props.sections
                    .filter((section) => section.cites?.includes(entry().id))
                    .map((section) => section.id);
                return (
                  <li
                    data-id={entry().id}
                    role="option"
                    aria-selected={open() === entry().id ? "true" : "false"}
                    aria-label={`${entry().title}, ${entry().domain}, ${entry().status}`}
                    tabindex={index() === active() ? 0 : -1}
                    class="ui-rshc__src"
                    data-status={entry().status}
                    data-open={shown() ? "" : undefined}
                    onClick={() =>
                      setOpen((current) => (current === entry().id ? null : entry().id))
                    }
                    onKeyDown={(event) => {
                      if (event.key !== "Enter" && event.key !== " ") return;
                      event.preventDefault();
                      setOpen((current) => (current === entry().id ? null : entry().id));
                    }}
                    onPointerEnter={() => setHover(() => entry().id)}
                    onPointerLeave={() =>
                      setHover((current) => (current === entry().id ? null : current))
                    }
                    onFocusIn={() => {
                      setActive(() => index());
                      setHover(() => entry().id);
                    }}
                    onFocusOut={(event) => {
                      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                        setHover((current) => (current === entry().id ? null : current));
                      }
                    }}
                  >
                    <Tile source={entry()} />
                    <span class="ui-rshc__src-text">
                      <span class="ui-rshc__src-title" dir="auto">
                        {entry().title}
                      </span>
                      <span class="ui-rshc__src-domain" dir="auto">
                        {entry().domain}
                      </span>
                    </span>
                    <span class="ui-rshc__src-state" aria-hidden="true">
                      {entry().status === "read" ? (
                        <Check />
                      ) : entry().status === "reading" && status() === "running" ? (
                        <span class="ui-rshc__spin" />
                      ) : entry().status === "skipped" ? (
                        "Skipped"
                      ) : null}
                    </span>
                    {shown() ? (
                      <span class="ui-rshc__pop">
                        <span class="ui-rshc__pop-head">
                          <Tile source={entry()} />
                          <span class="ui-rshc__pop-who">
                            <b dir="auto">{entry().title}</b>
                            <span dir="auto">{entry().domain}</span>
                          </span>
                        </span>
                        {entry().quote ? (
                          <span class="ui-rshc__quote">
                            <Quoted text={entry().quote!} mark={entry().mark} />
                          </span>
                        ) : null}
                        <span class="ui-rshc__pop-foot">
                          {feeds().length ? (
                            <>
                              <span>Cited in</span>
                              <For each={feeds()}>
                                {(id) => {
                                  const cited = (): ResearchSection | undefined =>
                                    props.sections.find((section) => section.id === id);
                                  return cited() ? (
                                    <span class="ui-rshc__chip" dir="auto">
                                      {cited()!.title}
                                    </span>
                                  ) : null;
                                }}
                              </For>
                            </>
                          ) : (
                            <span>{drawerFootOf(entry())}</span>
                          )}
                        </span>
                      </span>
                    ) : null}
                  </li>
                );
              }}
            </For>
          </ul>
        </div>
        <div class="ui-rshc__col ui-rshc__col--rep">
          <div class="ui-rshc__col-head">
            <span class="ui-rshc__doc">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="1.7"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="M3.5 10C3.5 6.22876 3.5 4.34315 4.7448 3.17157C5.98959 2 7.99306 2 12 2H12.7727C16.0339 2 17.6645 2 18.7969 2.79784C19.1214 3.02643 19.4094 3.29752 19.6523 3.60289C20.5 4.66867 20.5 6.20336 20.5 9.27273V11.8182C20.5 14.7814 20.5 16.2629 20.0311 17.4462C19.2772 19.3486 17.6829 20.8491 15.6616 21.5586C14.4044 22 12.8302 22 9.68182 22C7.88275 22 6.98322 22 6.26478 21.7478C5.10979 21.3424 4.19875 20.4849 3.76796 19.3979C3.5 18.7217 3.5 17.8751 3.5 16.1818V10Z" />
                <path d="M8 7H16M8 11.5H16M8 16H12" />
              </svg>
              Report
            </span>
          </div>
          {props.sections.length === 0 ? (
            <p class="ui-rshc__empty">
              {status() === "running" ? "The outline comes once it has searched" : "No sections"}
            </p>
          ) : null}
          <ol class="ui-rshc__secs">
            <For each={props.sections} keyed={(section) => section.id}>
              {(section, index) => (
                <li
                  data-sec={section().id}
                  class="ui-rshc__sec"
                  data-status={section().status}
                  data-now={section().status === "writing" ? "" : undefined}
                >
                  <span class="ui-rshc__sec-icon" aria-hidden="true">
                    {section().status === "done" ? (
                      <Check size={16} />
                    ) : section().status === "writing" ? (
                      <span class="ui-rshc__spin" />
                    ) : (
                      <span class="ui-rshc__dash" />
                    )}
                  </span>
                  <span class="ui-rshc__sec-text">
                    <span class="ui-rshc__sec-title">
                      <span class="ui-rshc__sec-n">{index() + 1}</span>
                      <span dir="auto" data-shine={section().status === "writing" ? "" : undefined}>
                        {section().title}
                      </span>
                      {section().deeper ? <span class="ui-rshc__tag">Deeper</span> : null}
                      <span class="ui-rshc__words">
                        {countOf(section().words ?? 0)
                          ? `${compactOf(countOf(section().words ?? 0))} words`
                          : ""}
                      </span>
                      {props.onDeeper &&
                      status() === "running" &&
                      section().status !== "done" &&
                      !section().deeper ? (
                        <Button
                          unstyled
                          type="button"
                          class="ui-rshc__deeper"
                          aria-label={`Dig deeper into ${section().title}`}
                          title="Dig deeper"
                          onClick={() => props.onDeeper?.(section().id)}
                        >
                          <svg
                            width="13"
                            height="13"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            stroke-width="1.8"
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            aria-hidden="true"
                          >
                            <path d="M17.5 17.5L22 22" />
                            <path d="M20 11C20 6.02944 15.9706 2 11 2C6.02944 2 2 6.02944 2 11C2 15.9706 6.02944 20 11 20C15.9706 20 20 15.9706 20 11Z" />
                            <path d="M11 7.5V14.5M7.5 11H14.5" />
                          </svg>
                        </Button>
                      ) : null}
                    </span>
                    <span class="ui-rshc__sec-line">
                      <span class="ui-rshc__sec-sum" dir="auto">
                        {summaryOf(section())}
                      </span>
                      {section().cites?.length ? (
                        <span
                          class="ui-rshc__cites"
                          aria-label={`${section().cites!.length} citations`}
                        >
                          <For each={section().cites!.slice(0, 3)}>
                            {(id) => {
                              const cited = (): ResearchSource | undefined =>
                                props.sources.find((source) => source.id === id);
                              return (
                                <Show when={cited()}>
                                  {(source) => (
                                    <span class="ui-rshc__cite">
                                      <Tile source={source()} small />
                                    </span>
                                  )}
                                </Show>
                              );
                            }}
                          </For>
                          {section().cites!.length > 3 ? (
                            <span class="ui-rshc__more">{`+${section().cites!.length - 3}`}</span>
                          ) : null}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </li>
              )}
            </For>
          </ol>
        </div>
      </div>
      <footer class="ui-rshc__foot">
        <div class="ui-rshc__stats">
          <div class="ui-rshc__stat">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              class="ui-rshc__stat-icon"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M8 12C8 18 12 22 12 22C12 22 16 18 16 12C16 6 12 2 12 2C12 2 8 6 8 12Z" />
              <path d="M21 15H3" />
              <path d="M21 9H3" />
            </svg>
            <span>Sources</span>
            <b>
              {read()}
              <i> / {props.sources.filter((entry) => entry.status !== "skipped").length}</i>
            </b>
          </div>
          <div class="ui-rshc__stat">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              class="ui-rshc__stat-icon"
            >
              <path d="M14 16C14 14.1144 14 13.1716 14.5858 12.5858C15.1716 12 16.1144 12 18 12C19.8856 12 20.8284 12 21.4142 12.5858C22 13.1716 22 14.1144 22 16C22 17.8856 22 18.8284 21.4142 19.4142C20.8284 20 19.8856 20 18 20C16.1144 20 15.1716 20 14.5858 19.4142C14 18.8284 14 17.8856 14 16Z" />
              <path d="M14 16V11.8626C14 8.19569 16.5157 5.08584 20 4" />
              <path d="M2 16C2 14.1144 2 13.1716 2.58579 12.5858C3.17157 12 4.11438 12 6 12C7.88562 12 8.82843 12 9.41421 12.5858C10 13.1716 10 14.1144 10 16C10 17.8856 10 18.8284 9.41421 19.4142C8.82843 20 7.88562 20 6 20C4.11438 20 3.17157 20 2.58579 19.4142C2 18.8284 2 17.8856 2 16Z" />
              <path d="M2 16V11.8626C2 8.19569 4.51571 5.08584 8 4" />
            </svg>
            <span>Citations</span>
            <b>{groupOf(citations())}</b>
          </div>
          <div class="ui-rshc__stat">
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
              class="ui-rshc__stat-icon"
            >
              <path d="M3 6H21" />
              <path d="M3 10H15" />
              <path d="M3 14H21" />
              <path d="M3 18H11" />
            </svg>
            <span>Words</span>
            <b>{compactOf(words())}</b>
          </div>
        </div>
        {status() === "done" && props.onOpen ? (
          <Button
            unstyled
            type="button"
            class="ui-rshc__btn ui-rshc__btn--primary"
            style={{ "color-scheme": "light" }}
            onClick={() => props.onOpen?.()}
          >
            Open report
          </Button>
        ) : (
          <div
            class="ui-rshc__stat ui-rshc__stat--ring"
            aria-label={`${written()} of ${props.sections.length} sections written`}
          >
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              aria-hidden="true"
              class="ui-rshc__ring"
            >
              <circle cx="8" cy="8" r="6" />
              <circle
                cx="8"
                cy="8"
                r="6"
                pathLength={100}
                data-fill=""
                style={{ "stroke-dasharray": `${percent()}, 100` }}
              />
            </svg>
            <b>
              {written()}/{props.sections.length}
            </b>
            <span>sections</span>
          </div>
        )}
      </footer>
      <span class="ui-rshc__sr" aria-live="polite">
        {announcement()}
      </span>
    </section>
  );
}
