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
import "@danzatsu/agent-ui-core/css/agent-workbench/agent-workbench.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export interface WorkbenchDetail {
  label: string;
  value: string;
}

export interface WorkbenchTool {
  id: string;
  name: string;
  logo?: JSX.Element;
  scope?: string;
  last?: string;
  when?: string;
  running?: boolean;
  details?: WorkbenchDetail[];
}

export interface WorkbenchFile {
  id: string;
  name: string;
  logo?: JSX.Element;
  meta?: string;
  details?: WorkbenchDetail[];
}

export interface WorkbenchStep {
  id: string;
  label: string;
  /** Where the step reaches: a tool id, "files" or "user" — the wire to it carries the light. */
  at?: string;
  icon?: JSX.Element;
  running?: boolean;
  state?: "done" | "running" | "failed";
}

export interface WorkbenchUser {
  name: string;
  message: string;
  photo?: string;
  avatar?: JSX.Element;
}

export interface WorkbenchAgent {
  id: string;
  name: string;
  subtitle?: string;
  details?: WorkbenchDetail[];
}

export interface AgentWorkbenchProps {
  user: WorkbenchUser;
  agent: WorkbenchAgent;
  tools?: WorkbenchTool[];
  files?: WorkbenchFile[];
  steps?: WorkbenchStep[];
  reading?: string;
  done?: boolean;
  title?: string;
  className?: string;
}

const NO_TOOLS: WorkbenchTool[] = [];
const NO_FILES: WorkbenchFile[] = [];
const NO_STEPS: WorkbenchStep[] = [];

const TOOL_SLOTS = 4;
const FILE_SLOTS = 4;
const CARD_TOOL_WIDTH = 236;
const DRAWER_LEAVE = 130;

// The capture page is a light-scheme document, so the transparent overlay buttons keep the
// user agent colors of that scheme even inside a dark host.
const HIT_STYLE: JSX.CSSProperties = { "color-scheme": "light" };

interface Wire {
  d: string;
  length: number;
  on: boolean;
}

interface Port {
  id: string;
  x: number;
  y: number;
  on: boolean;
}

interface Geometry {
  width: number;
  height: number;
  wires: Wire[];
  ports: Port[];
}

interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  cx: number;
  cy: number;
}

const EMPTY_GEOMETRY: Geometry = { width: 0, height: 0, wires: [], ports: [] };

const MARKS = [0, 1, 2, 3, 4, 5, 6, 7, 8];
const SLOTS = [0, 1, 2];
const LIGHTS = [0, 1, 2, 3, 4, 5, 6, 7];

const round = (value: number) => Math.round(value * 1000) / 1000;

function AgentMark(props: { id?: string; busy?: boolean; person?: boolean }) {
  const hash = () => {
    let value = 0;
    for (const character of props.id ?? "") value = (value * 31 + character.charCodeAt(0)) | 0;
    return value;
  };
  return (
    <span
      class="ui-awbc__mark"
      aria-hidden="true"
      data-busy={props.busy ? "" : undefined}
      data-person={props.person ? "" : undefined}
    >
      <For each={MARKS}>
        {(index) => (
          <i
            data-on={props.person || index === 4 || ((hash() >>> index) & 1) === 1 ? "" : undefined}
            style={
              props.person
                ? undefined
                : { "animation-delay": `${(Math.floor(index / 3) + (index % 3)) * 120}ms` }
            }
          />
        )}
      </For>
    </span>
  );
}

function Spinner() {
  return (
    <svg
      class="ui-awbc__spinner"
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle
        cx="12"
        cy="12"
        r="8.5"
        stroke="currentColor"
        stroke-opacity="0.25"
        stroke-width="2.5"
      />
      <path
        d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-width="2.5"
      />
    </svg>
  );
}

function Check() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path
        d="M2.5 6.4 4.9 8.8 9.5 3.6"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      />
    </svg>
  );
}

function Cross() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M3 3l6 6M9 3 3 9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
    </svg>
  );
}

function Page() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4 1.5h4.6L12 4.9v9.6H4z"
        stroke="currentColor"
        stroke-width="1.2"
        stroke-linejoin="round"
      />
      <path d="M8.4 1.7V5h3.3" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" />
    </svg>
  );
}

function Folder(props: { id: string }) {
  return (
    <svg viewBox="0 0 32 26" aria-hidden="true">
      <defs>
        <linearGradient id={`ui-awbc-folder-${props.id}-b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#3E9FDF" />
          <stop offset="1" stop-color="#2B88D2" />
        </linearGradient>
        <linearGradient id={`ui-awbc-folder-${props.id}-f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#74C9F9" />
          <stop offset="1" stop-color="#5BB6EE" />
        </linearGradient>
      </defs>
      <path
        d="M3.2 0h7.6c1.1 0 1.8.3 2.6 1l1.5 1.3c.6.5 1.2.7 2 .7h11.9A3.2 3.2 0 0 1 32 6.2v16.6a3.2 3.2 0 0 1-3.2 3.2H3.2A3.2 3.2 0 0 1 0 22.8V3.2A3.2 3.2 0 0 1 3.2 0Z"
        fill={`url(#ui-awbc-folder-${props.id}-b)`}
      />
      <rect y="5" width="32" height="21" rx="3.2" fill={`url(#ui-awbc-folder-${props.id}-f)`} />
      <rect x="0.6" y="5.3" width="30.8" height="0.8" rx="0.4" fill="#fff" opacity="0.28" />
      <rect y="21.2" width="32" height="0.7" fill="#fff" opacity="0.22" />
      <rect y="22.8" width="32" height="0.7" fill="#fff" opacity="0.16" />
    </svg>
  );
}

function facts(rows: WorkbenchDetail[] | undefined) {
  return rows && rows.length > 0 ? (
    <dl class="ui-awbc__facts">
      <For each={rows} keyed={(row) => row.label}>
        {(row) => (
          <div>
            <dt>{row().label}</dt>
            <dd>{row().value}</dd>
          </div>
        )}
      </For>
    </dl>
  ) : null;
}

export function AgentWorkbench(props: AgentWorkbenchProps) {
  const [openId, setOpenId] = createSignal<string | null>(null);
  const [leavingId, setLeavingId] = createSignal<string | null>(null);
  const [placement, setPlacement] = createSignal<{ side: "below" | "above"; align?: "end" }>({
    side: "below",
  });
  const [photoFailed, setPhotoFailed] = createSignal(false);
  const [geometry, setGeometry] = createSignal<Geometry>(EMPTY_GEOMETRY);

  const gradientId = createUniqueId().replace(/[^a-zA-Z0-9_-]/g, "");
  const workId = createUniqueId();

  let timer: number | undefined;
  let stageEl: HTMLDivElement | undefined;
  let userEl: HTMLDivElement | undefined;
  let agentEl: HTMLDivElement | undefined;
  let filesEl: HTMLDivElement | undefined;
  const toolEls: (HTMLDivElement | undefined)[] = [];
  const triggers = new Map<string, HTMLButtonElement | null>();
  let signature = "";

  const tools = () => (props.tools === undefined ? NO_TOOLS : props.tools);
  const files = () => (props.files === undefined ? NO_FILES : props.files);
  const steps = () => (props.steps === undefined ? NO_STEPS : props.steps);
  const done = () => (props.done === undefined ? false : props.done);

  const shownTools = createMemo(() => {
    const list = tools();
    return list.length > TOOL_SLOTS ? list.slice(0, TOOL_SLOTS - 1) : list;
  });
  const restTools = createMemo(() => tools().slice(shownTools().length));
  const shownFiles = createMemo(() => files().slice(0, FILE_SLOTS));
  const restFiles = createMemo(() => files().slice(shownFiles().length));
  const recent = createMemo(() => steps().slice(-3).toReversed());
  const runningStep = createMemo(() => steps().find((step) => step.running));
  const activeAt = createMemo(() => (done() ? null : (runningStep()?.at ?? null)));

  const stateLabel = () => (done() ? "Done" : "Working");
  const drawerOpen = () => openId() ?? leavingId();
  const leaving = () => leavingId() !== null && openId() === null;

  const stepText = (step: WorkbenchStep) => step.label || (done() ? "Done" : "Working…");

  const close = (id: string | null) => {
    if (!id) return;
    setOpenId(() => null);
    setLeavingId(() => id);
    clearTimeout(timer);
    timer = window.setTimeout(() => setLeavingId(() => null), DRAWER_LEAVE);
  };

  const toggle = (id: string, element: HTMLElement | null) => {
    if (openId() === id) {
      close(id);
      return;
    }
    if (element) {
      const rect = element.getBoundingClientRect();
      setPlacement({
        side: rect.bottom + 240 > window.innerHeight ? "above" : "below",
        align: rect.left > window.innerWidth * 0.55 ? "end" : undefined,
      });
    } else {
      setPlacement({ side: "below" });
    }
    setLeavingId(() => null);
    setOpenId(() => id);
  };

  createEffect(
    () => openId(),
    (current) => {
      if (!current) return undefined;
      const onDown = (event: PointerEvent) => {
        const target = event.target;
        if (!(target instanceof Node)) return;
        const trigger = triggers.get(current);
        if (trigger?.contains(target)) return;
        if (document.querySelector(".ui-awbc__pop")?.contains(target)) return;
        close(current);
      };
      const onKey = (event: KeyboardEvent) => {
        if (event.key !== "Escape") return;
        close(current);
        triggers.get(current)?.focus();
      };
      document.addEventListener("pointerdown", onDown);
      document.addEventListener("keydown", onKey);
      return () => {
        document.removeEventListener("pointerdown", onDown);
        document.removeEventListener("keydown", onKey);
      };
    },
  );

  onSettled(() => () => {
    clearTimeout(timer ?? undefined);
  });

  createEffect(
    () => [activeAt(), shownTools()] as const,
    ([active, shown]) => {
      const stage = stageEl;
      if (!stage) return undefined;
      const update = () => {
        const base = stage.getBoundingClientRect();
        if (base.width < 1 || base.height < 1) return;
        const box = (element: HTMLElement | undefined): Box | null => {
          if (!element) return null;
          const rect = element.getBoundingClientRect();
          if (rect.width < 1) return null;
          return {
            left: rect.left - base.left,
            top: rect.top - base.top,
            right: rect.right - base.left,
            bottom: rect.bottom - base.top,
            width: rect.width,
            height: rect.height,
            cx: rect.left - base.left + rect.width / 2,
            cy: rect.top - base.top + rect.height / 2,
          };
        };

        const wires: Wire[] = [];
        const ports: Port[] = [];
        const horizontal = (from: Box, to: Box, on: boolean, id: string) => {
          const y = round((from.cy + to.cy) / 2);
          const x1 = round(from.right);
          const x2 = round(to.left);
          wires.push({ d: `M${x1} ${y}H${x2}`, length: Math.abs(x2 - x1), on });
          ports.push({ id: `${id}-from`, x: x1, y, on }, { id: `${id}-to`, x: x2, y, on });
        };

        const userBox = box(userEl);
        const agentBox = box(agentEl);
        const filesBox = box(filesEl);

        if (userBox && agentBox) horizontal(userBox, agentBox, active === "user", "user-agent");
        if (agentBox && filesBox) horizontal(agentBox, filesBox, active === "files", "agent-files");

        if (agentBox) {
          shown.forEach((tool, index) => {
            const target = box(toolEls[index]);
            if (!target) return;
            const on = tool.id === active;
            const inset = agentBox.width * 0.25;
            const source = round(
              Math.min(
                Math.max(target.cx, agentBox.left + inset),
                agentBox.left + agentBox.width - inset,
              ),
            );
            const bottom = round(agentBox.bottom);
            const top = round(target.top);
            const middle = round((agentBox.bottom + target.top) / 2);
            const dx = target.cx - source;
            const radius = Math.min(10, Math.abs(dx) / 2, (target.top - agentBox.bottom) / 4);
            let d: string;
            let length: number;
            if (Math.abs(dx) < 1 || target.top <= agentBox.bottom) {
              d = `M${source} ${bottom}V${top}`;
              length = top - bottom;
            } else {
              const direction = dx > 0 ? 1 : -1;
              const targetX = round(target.cx);
              d =
                `M${source} ${bottom}V${round(middle - radius)}` +
                `Q${source} ${middle} ${round(source + direction * radius)} ${middle}` +
                `H${round(targetX - direction * radius)}` +
                `Q${targetX} ${middle} ${targetX} ${round(middle + radius)}` +
                `V${top}`;
              length = top - bottom + Math.abs(dx);
            }
            wires.push({ d, length, on });
            ports.push(
              { id: `tool-${tool.id}-from`, x: source, y: bottom, on },
              { id: `tool-${tool.id}-to`, x: round(target.cx), y: top, on },
            );
          });
        }

        const next: Geometry = {
          width: round(base.width),
          height: round(base.height),
          wires,
          ports,
        };
        const key = JSON.stringify(next);
        if (key === signature) return;
        signature = key;
        setGeometry(next);
      };

      update();
      if (typeof ResizeObserver === "undefined") return undefined;
      const observer = new ResizeObserver(update);
      for (const element of [stage, userEl, agentEl, filesEl]) {
        if (element) observer.observe(element);
      }
      for (const element of toolEls) if (element) observer.observe(element);
      return () => observer.disconnect();
    },
  );

  const activeWire = () => geometry().wires.find((wire) => wire.on);

  return (
    <section class={cn("ui-awbc", props.className)} aria-label={props.title ?? "Agent workbench"}>
      <div
        class="ui-awbc__stage"
        ref={(element) => {
          stageEl = element;
        }}
      >
        <svg
          class="ui-awbc__wires"
          width={geometry().width}
          height={geometry().height}
          viewBox={`0 0 ${geometry().width} ${geometry().height}`}
          aria-hidden="true"
        >
          <For each={geometry().wires} keyed={(wire) => wire.d}>
            {(wire) => (
              <path class="ui-awbc__wire" data-on={wire().on ? "" : undefined} d={wire().d} />
            )}
          </For>
          <Show when={activeWire()}>
            {(wire) => (
              <g class="ui-awbc__light">
                <For each={LIGHTS}>
                  {(index) => (
                    <path
                      d={wire().d}
                      style={{
                        "stroke-dasharray": `${round((index + 1) * wire().length * 0.0875)}, ${round(
                          wire().length * 2.4,
                        )}`,
                      }}
                    />
                  )}
                </For>
              </g>
            )}
          </Show>
        </svg>
        <svg
          class="ui-awbc__wires ui-awbc__ports"
          width={geometry().width}
          height={geometry().height}
          viewBox={`0 0 ${geometry().width} ${geometry().height}`}
          aria-hidden="true"
        >
          <For each={geometry().ports} keyed={(port) => port.id}>
            {(port) => (
              <circle
                cx={port().x}
                cy={port().y}
                r="3.25"
                class="ui-awbc__port"
                data-on={port().on ? "" : undefined}
              />
            )}
          </For>
        </svg>

        <div
          class="ui-awbc__card ui-awbc__user"
          data-on={steps().length ? "" : undefined}
          ref={(element) => {
            userEl = element;
          }}
        >
          <div class="ui-awbc__who">
            <span class="ui-awbc__avatar" data-photo={props.user.photo ? "" : undefined}>
              {props.user.avatar ??
                (props.user.photo && !photoFailed() ? (
                  <img alt="" src={props.user.photo} onError={() => setPhotoFailed(() => true)} />
                ) : (
                  <AgentMark person />
                ))}
            </span>
            <span class="ui-awbc__name" dir="auto">
              {props.user.name}
            </span>
          </div>
          <p class="ui-awbc__message" dir="auto">
            <span>{props.user.message}</span>
          </p>
        </div>

        <div
          class="ui-awbc__card ui-awbc__agent"
          data-open={openId() === "agent" ? "" : undefined}
          ref={(element) => {
            agentEl = element;
          }}
        >
          <Button
            unstyled
            type="button"
            class="ui-awbc__hit"
            style={HIT_STYLE}
            data-awbc-trigger=""
            aria-label={`${props.agent.name} – details`}
            aria-expanded={openId() === "agent" ? "true" : "false"}
            ref={(element) => {
              triggers.set("agent", element);
            }}
            onClick={(event) => toggle("agent", event.currentTarget)}
          />
          <div class="ui-awbc__agent-head">
            <span class="ui-awbc__avatar">
              <AgentMark id={props.agent.id} busy={!done()} />
            </span>
            <span class="ui-awbc__agent-who">
              <b dir="auto">{props.agent.name}</b>
              <Show when={props.agent.subtitle}>
                {(subtitle) => <span dir="auto">{subtitle()}</span>}
              </Show>
            </span>
            <span class="ui-awbc__state" data-done={done() ? "" : undefined}>
              {done() ? <Check /> : <Spinner />}
              {stateLabel()}
            </span>
          </div>
          <ol class="ui-awbc__work" aria-label="What it does" aria-live="polite" id={workId}>
            <For each={SLOTS}>
              {(index) => {
                const step = () => recent()[index];
                const live = (current: WorkbenchStep) =>
                  !done() && (current.running === true || current.state === "running");
                return (
                  <Show
                    when={step()}
                    keyed
                    fallback={
                      index === 0 && recent().length === 0 ? (
                        <li class="ui-awbc__step ui-awbc__waiting">
                          <span class="ui-awbc__step-text" dir="auto">
                            Waiting for a request
                          </span>
                        </li>
                      ) : (
                        <li class="ui-awbc__step" data-empty="" aria-hidden="true" />
                      )
                    }
                  >
                    {(current) => (
                      <li class="ui-awbc__step" data-live={live(current) ? "" : undefined}>
                        <Show
                          when={current.icon}
                          fallback={
                            <span class="ui-awbc__step-icon" aria-hidden="true">
                              {live(current) ? (
                                <i class="ui-awbc__spin" />
                              ) : current.state === "failed" ? (
                                <Cross />
                              ) : (
                                <Check />
                              )}
                            </span>
                          }
                        >
                          {(icon) => (
                            <span class="ui-awbc__step-logo" aria-hidden="true">
                              {icon()}
                            </span>
                          )}
                        </Show>
                        <span class="ui-awbc__step-text" dir="auto">
                          <Show when={live(current)} fallback={stepText(current)}>
                            <span class="ui-awbc__shine">{stepText(current)}</span>
                          </Show>
                        </span>
                      </li>
                    )}
                  </Show>
                );
              }}
            </For>
          </ol>
          <Show when={drawerOpen() === "agent"}>
            <div
              class="ui-awbc__pop"
              data-side="below"
              data-leaving={leaving() ? "" : undefined}
              role="region"
              aria-label={`${props.agent.name} details`}
            >
              <div class="ui-awbc__pop-head">
                <span class="ui-awbc__avatar">
                  <AgentMark id={props.agent.id} person={done()} />
                </span>
                <span class="ui-awbc__pop-who">
                  <b>{props.agent.name}</b>
                  <Show when={props.agent.subtitle}>{(subtitle) => <span>{subtitle()}</span>}</Show>
                </span>
                <span class="ui-awbc__tag" data-state={done() ? "used" : "on"}>
                  {stateLabel()}
                </span>
              </div>
              {facts(props.agent.details)}
              <div class="ui-awbc__pop-run">
                <span class="ui-awbc__pop-label">What it does now</span>
                <Show
                  when={recent().length}
                  fallback={<span class="ui-awbc__pop-none">Waiting for a request</span>}
                >
                  <ol class="ui-awbc__pop-steps">
                    <For each={recent()} keyed={(step) => step.id}>
                      {(step) => (
                        <li
                          data-live={
                            !done() && (step().running === true || step().state === "running")
                              ? ""
                              : undefined
                          }
                        >
                          <span class="ui-awbc__step-text">{stepText(step())}</span>
                        </li>
                      )}
                    </For>
                  </ol>
                </Show>
              </div>
            </div>
          </Show>
        </div>

        <div
          class="ui-awbc__card ui-awbc__files"
          ref={(element) => {
            filesEl = element;
          }}
        >
          <div class="ui-awbc__files-head">
            <span class="ui-awbc__folder">
              <Folder id={gradientId} />
            </span>
            <span class="ui-awbc__files-title">
              <b>Uploaded files</b>
              <span>
                {files().length} file{files().length === 1 ? "" : "s"}
              </span>
            </span>
          </div>
          <ul class="ui-awbc__file-list">
            <For each={shownFiles()} keyed={(file) => file.id}>
              {(file) => {
                const key = () => `file:${file().id}`;
                const open = () => drawerOpen() === key();
                onSettled(() => () => {
                  triggers.delete(key());
                });
                return (
                  <li class="ui-awbc__file-item">
                    <Button
                      unstyled
                      type="button"
                      class="ui-awbc__file"
                      data-awbc-trigger=""
                      data-on={props.reading === file().id ? "" : undefined}
                      aria-label={`${file().name} – details`}
                      aria-expanded={openId() === key() ? "true" : "false"}
                      ref={(element) => {
                        triggers.set(key(), element);
                      }}
                      onClick={(event) => toggle(key(), event.currentTarget)}
                    >
                      <span
                        class={cn(
                          "ui-awbc__file-logo",
                          file().logo ? undefined : "ui-awbc__file-icon",
                        )}
                        aria-hidden="true"
                      >
                        {file().logo ?? <Page />}
                      </span>
                      <span class="ui-awbc__file-name" dir="auto" title={file().name}>
                        {file().name}
                      </span>
                      <Show when={file().meta}>
                        {(meta) => <span class="ui-awbc__file-meta">{meta()}</span>}
                      </Show>
                    </Button>
                    <Show when={open()}>
                      <div
                        class="ui-awbc__pop"
                        data-side="below"
                        data-leaving={leaving() ? "" : undefined}
                        role="region"
                        aria-label={`${file().name} details`}
                      >
                        <div class="ui-awbc__pop-head">
                          <span
                            class={cn(
                              "ui-awbc__file-logo",
                              file().logo ? undefined : "ui-awbc__file-icon",
                            )}
                            aria-hidden="true"
                          >
                            {file().logo ?? <Page />}
                          </span>
                          <span class="ui-awbc__pop-who">
                            <b dir="auto">{file().name}</b>
                            <Show when={file().meta}>{(meta) => <span>{meta()}</span>}</Show>
                          </span>
                        </div>
                        {facts(file().details)}
                      </div>
                    </Show>
                  </li>
                );
              }}
            </For>
            <Show when={restFiles().length}>
              <li class="ui-awbc__file-item">
                <span class="ui-awbc__file-more">+{restFiles().length} more</span>
              </li>
            </Show>
          </ul>
        </div>

        <ul
          class="ui-awbc__tools"
          style={{
            "grid-template-columns":
              shownTools().length > 2
                ? `repeat(${shownTools().length}, minmax(0px, 1fr))`
                : `repeat(${Math.max(shownTools().length, 1)}, ${CARD_TOOL_WIDTH}px)`,
          }}
        >
          <For each={shownTools()} keyed={(tool) => tool.id}>
            {(tool, index) => {
              const key = () => `tool:${tool().id}`;
              const stepHere = () => steps().find((step) => step.at === tool().id);
              const live = () =>
                !done() && (tool().running === true || runningStep()?.at === tool().id);
              const used = () => !live() && stepHere() !== undefined;
              const open = () => drawerOpen() === key();
              const toolSteps = () => steps().filter((step) => step.at === tool().id);
              onSettled(() => () => {
                triggers.delete(key());
              });
              return (
                <li>
                  <div
                    class="ui-awbc__card ui-awbc__tool"
                    data-open={openId() === key() ? "" : undefined}
                    ref={(element) => {
                      toolEls[index()] = element;
                    }}
                  >
                    <Button
                      unstyled
                      type="button"
                      class="ui-awbc__hit"
                      style={HIT_STYLE}
                      data-awbc-trigger=""
                      aria-label={`${tool().name} – details`}
                      aria-expanded={openId() === key() ? "true" : "false"}
                      ref={(element) => {
                        triggers.set(key(), element);
                      }}
                      onClick={(event) => toggle(key(), event.currentTarget)}
                    />
                    <div class="ui-awbc__tool-head">
                      <span class="ui-awbc__tool-logo" aria-hidden="true">
                        {tool().logo ?? <Page />}
                      </span>
                      <span class="ui-awbc__tool-who">
                        <b dir="auto">{tool().name}</b>
                        <Show when={tool().scope}>
                          {(scope) => (
                            <span dir="auto" title={scope()}>
                              {scope()}
                            </span>
                          )}
                        </Show>
                      </span>
                      <span
                        class="ui-awbc__tag"
                        data-state={live() ? "on" : used() ? "used" : undefined}
                      >
                        {live() ? "Calling" : used() ? "Used" : "Ready"}
                      </span>
                    </div>
                    <p class="ui-awbc__tool-last" dir="auto">
                      <span class="ui-awbc__tool-what">
                        <Show when={live()} fallback={tool().last ?? "Nothing yet"}>
                          <span class="ui-awbc__shine">{stepHere()?.label || "Working…"}</span>
                        </Show>
                      </span>
                      <Show when={tool().when}>
                        {(when) => <span class="ui-awbc__tool-when">{when()}</span>}
                      </Show>
                    </p>
                    <Show when={open()}>
                      <div
                        class="ui-awbc__pop"
                        data-side={placement().side}
                        data-align={placement().align}
                        data-leaving={leaving() ? "" : undefined}
                        role="region"
                        aria-label={`${tool().name} details`}
                      >
                        <div class="ui-awbc__pop-head">
                          <span class="ui-awbc__tool-logo" aria-hidden="true">
                            {tool().logo ?? <Page />}
                          </span>
                          <span class="ui-awbc__pop-who">
                            <b dir="auto">{tool().name}</b>
                            <Show when={tool().scope}>{(scope) => <span>{scope()}</span>}</Show>
                          </span>
                          <span
                            class="ui-awbc__tag"
                            data-state={live() ? "on" : used() ? "used" : undefined}
                          >
                            {live() ? "Calling" : used() ? "Used" : "Ready"}
                          </span>
                        </div>
                        {facts(tool().details)}
                        <div class="ui-awbc__pop-run">
                          <span class="ui-awbc__pop-label">For this request</span>
                          <Show
                            when={toolSteps().length}
                            fallback={<span class="ui-awbc__pop-none">Nothing yet</span>}
                          >
                            <ol class="ui-awbc__pop-steps">
                              <For each={toolSteps()} keyed={(step) => step.id}>
                                {(step) => (
                                  <li
                                    data-live={
                                      !done() &&
                                      (step().running === true || step().state === "running")
                                        ? ""
                                        : undefined
                                    }
                                  >
                                    <span class="ui-awbc__step-text">{stepText(step())}</span>
                                  </li>
                                )}
                              </For>
                            </ol>
                          </Show>
                        </div>
                      </div>
                    </Show>
                  </div>
                </li>
              );
            }}
          </For>
          <Show when={restTools().length}>
            <li>
              <div class="ui-awbc__card ui-awbc__tool ui-awbc__more">
                <div class="ui-awbc__tool-head">
                  <span class="ui-awbc__more-logos" aria-hidden="true">
                    <For each={restTools()} keyed={(tool) => tool.id}>
                      {(tool) => <span class="ui-awbc__tool-logo">{tool().logo ?? <Page />}</span>}
                    </For>
                  </span>
                  <span class="ui-awbc__tool-who">
                    <b>+{restTools().length} more tools</b>
                  </span>
                </div>
                <p class="ui-awbc__tool-last">
                  <span class="ui-awbc__tool-what">
                    {restTools()
                      .map((tool) => tool.name)
                      .join(", ")
                      .slice(0, 40)}
                  </span>
                </p>
              </div>
            </li>
          </Show>
        </ul>
      </div>
    </section>
  );
}
