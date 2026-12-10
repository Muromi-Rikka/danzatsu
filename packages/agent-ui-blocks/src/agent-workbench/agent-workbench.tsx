"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/agent-workbench/agent-workbench.css";
import { Button } from "@danzatsu/agent-ui/button";

export interface WorkbenchDetail {
  label: string;
  value: string;
}

export interface WorkbenchTool {
  id: string;
  name: string;
  logo?: ReactNode;
  scope?: string;
  last?: string;
  when?: string;
  running?: boolean;
  details?: WorkbenchDetail[];
}

export interface WorkbenchFile {
  id: string;
  name: string;
  logo?: ReactNode;
  meta?: string;
  details?: WorkbenchDetail[];
}

export interface WorkbenchStep {
  id: string;
  label: string;
  /** Where the step reaches: a tool id, "files" or "user" — the wire to it carries the light. */
  at?: string;
  icon?: ReactNode;
  running?: boolean;
  state?: "done" | "running" | "failed";
}

export interface WorkbenchUser {
  name: string;
  message: string;
  photo?: string;
  avatar?: ReactNode;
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
const HIT_STYLE: CSSProperties = { colorScheme: "light" };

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

const round = (value: number) => Math.round(value * 1000) / 1000;

function AgentMark({ id, busy, person }: { id?: string; busy?: boolean; person?: boolean }) {
  let hash = 0;
  for (const character of id ?? "") hash = (hash * 31 + character.charCodeAt(0)) | 0;
  return (
    <span
      className="ui-awbc__mark"
      aria-hidden="true"
      data-busy={busy ? "" : undefined}
      data-person={person ? "" : undefined}
    >
      {Array.from({ length: 9 }, (_, index) => (
        <i
          key={index}
          data-on={person || index === 4 || ((hash >>> index) & 1) === 1 ? "" : undefined}
          style={
            person
              ? undefined
              : { animationDelay: `${(Math.floor(index / 3) + (index % 3)) * 120}ms` }
          }
        />
      ))}
    </span>
  );
}

function Spinner() {
  return (
    <svg
      className="ui-awbc__spinner"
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
        strokeOpacity="0.25"
        strokeWidth="2.5"
      />
      <path
        d="M12 3.5A8.5 8.5 0 0 1 20.5 12"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="2.5"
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
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function Cross() {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" aria-hidden="true">
      <path d="M3 3l6 6M9 3 3 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function Page() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M4 1.5h4.6L12 4.9v9.6H4z"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M8.4 1.7V5h3.3" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

function Folder({ id }: { id: string }) {
  return (
    <svg viewBox="0 0 32 26" aria-hidden="true">
      <defs>
        <linearGradient id={`ui-awbc-folder-${id}-b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3E9FDF" />
          <stop offset="1" stopColor="#2B88D2" />
        </linearGradient>
        <linearGradient id={`ui-awbc-folder-${id}-f`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#74C9F9" />
          <stop offset="1" stopColor="#5BB6EE" />
        </linearGradient>
      </defs>
      <path
        d="M3.2 0h7.6c1.1 0 1.8.3 2.6 1l1.5 1.3c.6.5 1.2.7 2 .7h11.9A3.2 3.2 0 0 1 32 6.2v16.6a3.2 3.2 0 0 1-3.2 3.2H3.2A3.2 3.2 0 0 1 0 22.8V3.2A3.2 3.2 0 0 1 3.2 0Z"
        fill={`url(#ui-awbc-folder-${id}-b)`}
      />
      <rect y="5" width="32" height="21" rx="3.2" fill={`url(#ui-awbc-folder-${id}-f)`} />
      <rect x="0.6" y="5.3" width="30.8" height="0.8" rx="0.4" fill="#fff" opacity="0.28" />
      <rect y="21.2" width="32" height="0.7" fill="#fff" opacity="0.22" />
      <rect y="22.8" width="32" height="0.7" fill="#fff" opacity="0.16" />
    </svg>
  );
}

function facts(rows: WorkbenchDetail[] | undefined) {
  return rows && rows.length > 0 ? (
    <dl className="ui-awbc__facts">
      {rows.map((row) => (
        <div key={row.label}>
          <dt>{row.label}</dt>
          <dd>{row.value}</dd>
        </div>
      ))}
    </dl>
  ) : null;
}

export function AgentWorkbench({
  user,
  agent,
  tools = NO_TOOLS,
  files = NO_FILES,
  steps = NO_STEPS,
  reading,
  done = false,
  title,
  className,
}: AgentWorkbenchProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [leavingId, setLeavingId] = useState<string | null>(null);
  const [placement, setPlacement] = useState<{ side: "below" | "above"; align?: "end" }>({
    side: "below",
  });
  const [photoFailed, setPhotoFailed] = useState(false);
  const [geometry, setGeometry] = useState<Geometry>(EMPTY_GEOMETRY);

  const gradientId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const workId = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const triggers = useRef(new Map<string, HTMLButtonElement | null>());
  const stageRef = useRef<HTMLDivElement | null>(null);
  const userRef = useRef<HTMLDivElement | null>(null);
  const agentRef = useRef<HTMLDivElement | null>(null);
  const filesRef = useRef<HTMLDivElement | null>(null);
  const toolRefs = useRef<(HTMLDivElement | null)[]>([]);
  const signature = useRef("");

  const shownTools = tools.length > TOOL_SLOTS ? tools.slice(0, TOOL_SLOTS - 1) : tools;
  const restTools = tools.slice(shownTools.length);
  const shownFiles = files.slice(0, FILE_SLOTS);
  const restFiles = files.slice(shownFiles.length);
  const recent = steps.slice(-3).toReversed();
  const runningStep = steps.find((step) => step.running);
  const activeAt = done ? null : (runningStep?.at ?? null);

  const close = useCallback((id: string | null) => {
    if (!id) return;
    setOpenId(null);
    setLeavingId(id);
    clearTimeout(timer.current ?? undefined);
    timer.current = setTimeout(() => setLeavingId(null), DRAWER_LEAVE);
  }, []);

  const toggle = useCallback(
    (id: string, element: HTMLElement | null) => {
      if (openId === id) {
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
      setLeavingId(null);
      setOpenId(id);
    },
    [close, openId],
  );

  useEffect(() => {
    if (!openId) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      const trigger = triggers.current.get(openId);
      if (trigger?.contains(target)) return;
      if (document.querySelector(".ui-awbc__pop")?.contains(target)) return;
      close(openId);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const id = openId;
      close(id);
      triggers.current.get(id)?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [close, openId]);

  useEffect(
    () => () => {
      clearTimeout(timer.current ?? undefined);
    },
    [],
  );

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      const base = stage.getBoundingClientRect();
      if (base.width < 1 || base.height < 1) return;
      const box = (element: HTMLElement | null): Box | null => {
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

      const userBox = box(userRef.current);
      const agentBox = box(agentRef.current);
      const filesBox = box(filesRef.current);

      if (userBox && agentBox) horizontal(userBox, agentBox, activeAt === "user", "user-agent");
      if (agentBox && filesBox) horizontal(agentBox, filesBox, activeAt === "files", "agent-files");

      if (agentBox) {
        shownTools.forEach((tool, index) => {
          const target = box(toolRefs.current[index] ?? null);
          if (!target) return;
          const on = tool.id === activeAt;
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
      if (key === signature.current) return;
      signature.current = key;
      setGeometry(next);
    };

    update();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(update);
    for (const element of [stage, userRef.current, agentRef.current, filesRef.current]) {
      if (element) observer.observe(element);
    }
    for (const element of toolRefs.current) if (element) observer.observe(element);
    return () => observer.disconnect();
  }, [activeAt, shownTools]);

  const activeWire = geometry.wires.find((wire) => wire.on);
  const stateLabel = done ? "Done" : "Working";
  const drawerOpen = openId ?? leavingId;
  const leaving = leavingId !== null && openId === null;

  const stepText = (step: WorkbenchStep) => step.label || (done ? "Done" : "Working…");

  return (
    <section className={cn("ui-awbc", className)} aria-label={title ?? "Agent workbench"}>
      <div className="ui-awbc__stage" ref={stageRef}>
        <svg
          className="ui-awbc__wires"
          width={geometry.width}
          height={geometry.height}
          viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          aria-hidden="true"
        >
          {geometry.wires.map((wire) => (
            <path
              key={wire.d}
              className="ui-awbc__wire"
              data-on={wire.on ? "" : undefined}
              d={wire.d}
            />
          ))}
          {activeWire ? (
            <g className="ui-awbc__light">
              {Array.from({ length: 8 }, (_, index) => (
                <path
                  key={index}
                  d={activeWire.d}
                  style={{
                    strokeDasharray: `${round((index + 1) * activeWire.length * 0.0875)}, ${round(
                      activeWire.length * 2.4,
                    )}`,
                  }}
                />
              ))}
            </g>
          ) : null}
        </svg>
        <svg
          className="ui-awbc__wires ui-awbc__ports"
          width={geometry.width}
          height={geometry.height}
          viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          aria-hidden="true"
        >
          {geometry.ports.map((port) => (
            <circle
              key={port.id}
              cx={port.x}
              cy={port.y}
              r="3.25"
              className="ui-awbc__port"
              data-on={port.on ? "" : undefined}
            />
          ))}
        </svg>

        <div
          className="ui-awbc__card ui-awbc__user"
          data-on={steps.length ? "" : undefined}
          ref={userRef}
        >
          <div className="ui-awbc__who">
            <span className="ui-awbc__avatar" data-photo={user.photo ? "" : undefined}>
              {user.avatar ??
                (user.photo && !photoFailed ? (
                  <img alt="" src={user.photo} onError={() => setPhotoFailed(true)} />
                ) : (
                  <AgentMark person />
                ))}
            </span>
            <span className="ui-awbc__name" dir="auto">
              {user.name}
            </span>
          </div>
          <p className="ui-awbc__message" dir="auto">
            <span>{user.message}</span>
          </p>
        </div>

        <div
          className="ui-awbc__card ui-awbc__agent"
          data-open={openId === "agent" ? "" : undefined}
          ref={agentRef}
        >
          <Button
            unstyled
            type="button"
            className="ui-awbc__hit"
            style={HIT_STYLE}
            data-awbc-trigger=""
            aria-label={`${agent.name} – details`}
            aria-expanded={openId === "agent"}
            ref={(element) => {
              triggers.current.set("agent", element);
            }}
            onClick={(event) => toggle("agent", event.currentTarget)}
          />
          <div className="ui-awbc__agent-head">
            <span className="ui-awbc__avatar">
              <AgentMark id={agent.id} busy={!done} />
            </span>
            <span className="ui-awbc__agent-who">
              <b dir="auto">{agent.name}</b>
              {agent.subtitle ? <span dir="auto">{agent.subtitle}</span> : null}
            </span>
            <span className="ui-awbc__state" data-done={done ? "" : undefined}>
              {done ? <Check /> : <Spinner />}
              {stateLabel}
            </span>
          </div>
          <ol className="ui-awbc__work" aria-label="What it does" aria-live="polite" id={workId}>
            {Array.from({ length: 3 }, (_, index) => {
              const step = recent[index];
              if (!step) {
                return index === 0 && recent.length === 0 ? (
                  <li key="waiting" className="ui-awbc__step ui-awbc__waiting">
                    <span className="ui-awbc__step-text" dir="auto">
                      Waiting for a request
                    </span>
                  </li>
                ) : (
                  <li
                    key={`empty-${index}`}
                    className="ui-awbc__step"
                    data-empty=""
                    aria-hidden="true"
                  />
                );
              }
              const live = !done && (step.running === true || step.state === "running");
              return (
                <li key={step.id} className="ui-awbc__step" data-live={live ? "" : undefined}>
                  {step.icon ? (
                    <span className="ui-awbc__step-logo" aria-hidden="true">
                      {step.icon}
                    </span>
                  ) : (
                    <span className="ui-awbc__step-icon" aria-hidden="true">
                      {live ? (
                        <i className="ui-awbc__spin" />
                      ) : step.state === "failed" ? (
                        <Cross />
                      ) : (
                        <Check />
                      )}
                    </span>
                  )}
                  <span className="ui-awbc__step-text" dir="auto">
                    {live ? (
                      <span className="ui-awbc__shine">{stepText(step)}</span>
                    ) : (
                      stepText(step)
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
          {drawerOpen === "agent" ? (
            <div
              className="ui-awbc__pop"
              data-side="below"
              data-leaving={leaving ? "" : undefined}
              role="region"
              aria-label={`${agent.name} details`}
            >
              <div className="ui-awbc__pop-head">
                <span className="ui-awbc__avatar">
                  <AgentMark id={agent.id} person={done} />
                </span>
                <span className="ui-awbc__pop-who">
                  <b>{agent.name}</b>
                  {agent.subtitle ? <span>{agent.subtitle}</span> : null}
                </span>
                <span className="ui-awbc__tag" data-state={done ? "used" : "on"}>
                  {stateLabel}
                </span>
              </div>
              {facts(agent.details)}
              <div className="ui-awbc__pop-run">
                <span className="ui-awbc__pop-label">What it does now</span>
                {recent.length ? (
                  <ol className="ui-awbc__pop-steps">
                    {recent.map((step) => (
                      <li
                        key={step.id}
                        data-live={
                          !done && (step.running === true || step.state === "running")
                            ? ""
                            : undefined
                        }
                      >
                        <span className="ui-awbc__step-text">{stepText(step)}</span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <span className="ui-awbc__pop-none">Waiting for a request</span>
                )}
              </div>
            </div>
          ) : null}
        </div>

        <div className="ui-awbc__card ui-awbc__files" ref={filesRef}>
          <div className="ui-awbc__files-head">
            <span className="ui-awbc__folder">
              <Folder id={gradientId} />
            </span>
            <span className="ui-awbc__files-title">
              <b>Uploaded files</b>
              <span>
                {files.length} file{files.length === 1 ? "" : "s"}
              </span>
            </span>
          </div>
          <ul className="ui-awbc__file-list">
            {shownFiles.map((file) => {
              const key = `file:${file.id}`;
              const open = drawerOpen === key;
              return (
                <li className="ui-awbc__file-item" key={file.id}>
                  <Button
                    unstyled
                    type="button"
                    className="ui-awbc__file"
                    data-awbc-trigger=""
                    data-on={reading === file.id ? "" : undefined}
                    aria-label={`${file.name} – details`}
                    aria-expanded={openId === key}
                    ref={(element) => {
                      triggers.current.set(key, element);
                    }}
                    onClick={(event) => toggle(key, event.currentTarget)}
                  >
                    <span
                      className={cn(
                        "ui-awbc__file-logo",
                        file.logo ? undefined : "ui-awbc__file-icon",
                      )}
                      aria-hidden="true"
                    >
                      {file.logo ?? <Page />}
                    </span>
                    <span className="ui-awbc__file-name" dir="auto" title={file.name}>
                      {file.name}
                    </span>
                    {file.meta ? <span className="ui-awbc__file-meta">{file.meta}</span> : null}
                  </Button>
                  {open ? (
                    <div
                      className="ui-awbc__pop"
                      data-side="below"
                      data-leaving={leaving ? "" : undefined}
                      role="region"
                      aria-label={`${file.name} details`}
                    >
                      <div className="ui-awbc__pop-head">
                        <span
                          className={cn(
                            "ui-awbc__file-logo",
                            file.logo ? undefined : "ui-awbc__file-icon",
                          )}
                          aria-hidden="true"
                        >
                          {file.logo ?? <Page />}
                        </span>
                        <span className="ui-awbc__pop-who">
                          <b dir="auto">{file.name}</b>
                          {file.meta ? <span>{file.meta}</span> : null}
                        </span>
                      </div>
                      {facts(file.details)}
                    </div>
                  ) : null}
                </li>
              );
            })}
            {restFiles.length ? (
              <li className="ui-awbc__file-item">
                <span className="ui-awbc__file-more">+{restFiles.length} more</span>
              </li>
            ) : null}
          </ul>
        </div>

        <ul
          className="ui-awbc__tools"
          style={{
            gridTemplateColumns:
              shownTools.length > 2
                ? `repeat(${shownTools.length}, minmax(0px, 1fr))`
                : `repeat(${Math.max(shownTools.length, 1)}, ${CARD_TOOL_WIDTH}px)`,
          }}
        >
          {shownTools.map((tool, index) => {
            const key = `tool:${tool.id}`;
            const stepHere = steps.find((step) => step.at === tool.id);
            const live = !done && (tool.running === true || runningStep?.at === tool.id);
            const used = !live && stepHere !== undefined;
            const open = drawerOpen === key;
            return (
              <li key={tool.id}>
                <div
                  className="ui-awbc__card ui-awbc__tool"
                  data-open={openId === key ? "" : undefined}
                  ref={(element) => {
                    toolRefs.current[index] = element;
                  }}
                >
                  <Button
                    unstyled
                    type="button"
                    className="ui-awbc__hit"
                    style={HIT_STYLE}
                    data-awbc-trigger=""
                    aria-label={`${tool.name} – details`}
                    aria-expanded={openId === key}
                    ref={(element) => {
                      triggers.current.set(key, element);
                    }}
                    onClick={(event) => toggle(key, event.currentTarget)}
                  />
                  <div className="ui-awbc__tool-head">
                    <span className="ui-awbc__tool-logo" aria-hidden="true">
                      {tool.logo ?? <Page />}
                    </span>
                    <span className="ui-awbc__tool-who">
                      <b dir="auto">{tool.name}</b>
                      {tool.scope ? (
                        <span dir="auto" title={tool.scope}>
                          {tool.scope}
                        </span>
                      ) : null}
                    </span>
                    <span
                      className="ui-awbc__tag"
                      data-state={live ? "on" : used ? "used" : undefined}
                    >
                      {live ? "Calling" : used ? "Used" : "Ready"}
                    </span>
                  </div>
                  <p className="ui-awbc__tool-last" dir="auto">
                    <span className="ui-awbc__tool-what">
                      {live ? (
                        <span className="ui-awbc__shine">{stepHere?.label || "Working…"}</span>
                      ) : (
                        (tool.last ?? "Nothing yet")
                      )}
                    </span>
                    {tool.when ? <span className="ui-awbc__tool-when">{tool.when}</span> : null}
                  </p>
                  {open ? (
                    <div
                      className="ui-awbc__pop"
                      data-side={placement.side}
                      data-align={placement.align}
                      data-leaving={leaving ? "" : undefined}
                      role="region"
                      aria-label={`${tool.name} details`}
                    >
                      <div className="ui-awbc__pop-head">
                        <span className="ui-awbc__tool-logo" aria-hidden="true">
                          {tool.logo ?? <Page />}
                        </span>
                        <span className="ui-awbc__pop-who">
                          <b dir="auto">{tool.name}</b>
                          {tool.scope ? <span>{tool.scope}</span> : null}
                        </span>
                        <span
                          className="ui-awbc__tag"
                          data-state={live ? "on" : used ? "used" : undefined}
                        >
                          {live ? "Calling" : used ? "Used" : "Ready"}
                        </span>
                      </div>
                      {facts(tool.details)}
                      <div className="ui-awbc__pop-run">
                        <span className="ui-awbc__pop-label">For this request</span>
                        {steps.filter((step) => step.at === tool.id).length ? (
                          <ol className="ui-awbc__pop-steps">
                            {steps
                              .filter((step) => step.at === tool.id)
                              .map((step) => (
                                <li
                                  key={step.id}
                                  data-live={
                                    !done && (step.running === true || step.state === "running")
                                      ? ""
                                      : undefined
                                  }
                                >
                                  <span className="ui-awbc__step-text">{stepText(step)}</span>
                                </li>
                              ))}
                          </ol>
                        ) : (
                          <span className="ui-awbc__pop-none">Nothing yet</span>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
          {restTools.length ? (
            <li>
              <div className="ui-awbc__card ui-awbc__tool ui-awbc__more">
                <div className="ui-awbc__tool-head">
                  <span className="ui-awbc__more-logos" aria-hidden="true">
                    {restTools.map((tool) => (
                      <span className="ui-awbc__tool-logo" key={tool.id}>
                        {tool.logo ?? <Page />}
                      </span>
                    ))}
                  </span>
                  <span className="ui-awbc__tool-who">
                    <b>+{restTools.length} more tools</b>
                  </span>
                </div>
                <p className="ui-awbc__tool-last">
                  <span className="ui-awbc__tool-what">
                    {restTools
                      .map((tool) => tool.name)
                      .join(", ")
                      .slice(0, 40)}
                  </span>
                </p>
              </div>
            </li>
          ) : null}
        </ul>
      </div>
    </section>
  );
}
