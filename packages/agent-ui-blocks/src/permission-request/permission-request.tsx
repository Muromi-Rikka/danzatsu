"use client";

import { Fragment, useId, useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/permission-request/permission-request.css";
import { Button } from "@danzatsu/agent-ui/button";
import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui/radio-group";

export type PermissionRisk = "safe" | "risky" | "destructive";
export type PermissionScope = "once" | "timed" | "always";

export interface PermissionAgent {
  name: string;
  model?: string;
  avatar?: ReactNode;
}

export interface PermissionPreview {
  id: string;
  label: string;
  meta?: string;
  icon?: ReactNode;
}

export interface PermissionDecision {
  allow: boolean;
  scope: PermissionScope;
  at: number;
  until?: number;
}

export interface PermissionRequestProps {
  agent: PermissionAgent;
  action: string;
  target?: string;
  toolIcon?: ReactNode;
  risk?: PermissionRisk;
  reason?: string;
  preview?: PermissionPreview[];
  previewTitle?: string;
  previewLimit?: number;
  scopes?: PermissionScope[];
  scope?: PermissionScope;
  defaultScope?: PermissionScope;
  onScopeChange?: (scope: PermissionScope) => void;
  duration?: number;
  decision?: PermissionDecision | null;
  defaultDecision?: PermissionDecision | null;
  onDecisionChange?: (decision: PermissionDecision | null) => void;
  now?: number;
  className?: string;
}

/** Hugeicons Free (MIT) — alert. */
const RISK_ICON = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
    <path
      d="M12 9V13"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
    <path
      d="M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.5"
    />
  </svg>
);

/** Hugeicons Free (MIT) — file. */
const FILE_ICON = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4 12.0001V8.00008C4 5.17166 4 3.75744 4.87868 2.87876C5.75736 2.00008 7.17157 2.00008 10 2.00008H14C16.8284 2.00008 18.2426 2.00008 19.1213 2.87876C20 3.75744 20 5.17166 20 8.00008V16.0001C20 18.8285 20 20.2427 19.1213 21.1214C18.2426 22.0001 16.8284 22.0001 14 22.0001H10C7.17157 22.0001 5.75736 22.0001 4.87868 21.1214C4 20.2427 4 18.8285 4 16.0001V12.0001Z"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M8 7H16M8 12H16M8 17H12"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="1.5"
    />
  </svg>
);

/** Hugeicons Free (MIT) — checkmark. */
const CHECK_ICON = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M4 12.5L9 17.5L20 6.5"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    />
  </svg>
);

/** Hugeicons Free (MIT) — cancel. */
const CROSS_ICON = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M18 6L6 18M6 6L18 18"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    />
  </svg>
);

/** Hugeicons Free (MIT) — clock. */
const CLOCK_ICON = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
    <path d="M12 7V12L15 14" stroke="currentColor" strokeLinecap="round" strokeWidth="1.6" />
  </svg>
);

const MINUTE = 60_000;
const DAY = 24 * 60;

function durationWords(minutes: number): string {
  if (minutes >= DAY && minutes % DAY === 0) {
    return `${minutes / DAY} day${minutes === DAY ? "" : "s"}`;
  }
  if (minutes % 60 === 0) {
    return `${minutes / 60} hour${minutes === 60 ? "" : "s"}`;
  }
  return `${minutes} min`;
}

const scopeLabel = (scope: PermissionScope, minutes: number): string =>
  scope === "once"
    ? "Allow once"
    : scope === "always"
      ? "Always allow"
      : `Allow for ${durationWords(minutes)}`;

const scopeChoice = (scope: PermissionScope, minutes: number): string =>
  scope === "once" ? "Just once" : scope === "always" ? "Always" : durationWords(minutes);

const timeText = (at: number, reference: number): string => {
  const date = new Date(at);
  const time = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (date.toDateString() === new Date(reference).toDateString()) return time;
  const near = Math.abs(at - reference) < 6 * DAY * MINUTE;
  const day = date.toLocaleDateString(
    [],
    near ? { weekday: "short" } : { month: "short", day: "numeric" },
  );
  return `${day} ${time}`;
};

const leftText = (ms: number): string => {
  const minutes = Math.max(0, Math.ceil(ms / MINUTE));
  if (minutes >= DAY) {
    const hours = Math.floor((minutes % DAY) / 60);
    return `${Math.floor(minutes / DAY)} d ${hours ? `${hours} h ` : ""}left`;
  }
  if (minutes >= 60) {
    return `${Math.floor(minutes / 60)} h ${minutes % 60 ? `${minutes % 60} min ` : ""}left`;
  }
  return `${minutes} min left`;
};

const allowedScopes = (risk: PermissionRisk, scopes?: PermissionScope[]): PermissionScope[] => {
  const base = (scopes ?? ["once", "timed", "always"]).filter((scope) =>
    (["once", "timed", "always"] as PermissionScope[]).includes(scope),
  );
  return risk === "destructive" ? base.filter((scope) => scope !== "always") : base;
};

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word.charAt(0).toUpperCase())
    .join("");

// Detail counts like "+12 −3" repeat words, so the key carries the occurrence too.
const metaParts = (meta: string): { key: string; part: string }[] => {
  const seen = new Map<string, number>();
  return meta
    .trim()
    .split(/\s+/)
    .map((part) => {
      const count = (seen.get(part) ?? 0) + 1;
      seen.set(part, count);
      return { key: `${part}#${count}`, part };
    });
};

export function PermissionRequest({
  agent,
  action,
  target,
  toolIcon,
  risk = "risky",
  reason,
  preview,
  previewTitle = "What will happen",
  previewLimit = 3,
  scopes,
  scope,
  defaultScope = "once",
  onScopeChange,
  duration = 60,
  decision,
  defaultDecision,
  onDecisionChange,
  now,
  className,
}: PermissionRequestProps) {
  const uid = useId();
  const [picked, setPicked] = useState<PermissionScope | null>(null);
  const [resolved, setResolved] = useState<PermissionDecision | null>(defaultDecision ?? null);
  const [expanded, setExpanded] = useState(false);

  const current = decision === undefined ? resolved : decision;
  const choices = useMemo(() => allowedScopes(risk, scopes), [risk, scopes]);
  const chosenScope = scope ?? picked ?? defaultScope;
  const effective = choices.includes(chosenScope) ? chosenScope : (choices[0] ?? "once");

  const minutes = duration > 0 ? Math.max(1, Math.round(duration)) : 60;
  const limit = previewLimit >= 0 ? Math.floor(previewLimit) : 3;

  // The chunk only ticks while a timed grant runs and no fixed clock came in.
  const clock = useNow(
    now === undefined &&
      current?.allow === true &&
      current.scope === "timed" &&
      typeof current.until === "number",
    now,
  );
  const stamp = now ?? clock;

  const expiresAt = current?.until;
  const left = expiresAt !== undefined ? Math.max(0, expiresAt - stamp) : 0;
  const expired = current?.allow === true && expiresAt !== undefined && stamp >= expiresAt;
  const kind: "pending" | "allowed" | "denied" | "expired" = !current
    ? "pending"
    : !current.allow
      ? "denied"
      : expired
        ? "expired"
        : "allowed";

  const finished = current !== null && current !== undefined && kind !== "pending";
  const total = expiresAt !== undefined && current ? Math.max(1, expiresAt - current.at) : 1;

  const rows = preview ?? [];
  const visible = expanded ? rows : rows.slice(0, limit);
  const rest = rows.length - visible.length;
  const where = target ?? agent.model;
  const name = agent.name.trim() || "Agent";

  const chooseScope = (next: PermissionScope) => {
    setPicked(next);
    onScopeChange?.(next);
  };

  const settle = (allow: boolean) => {
    const next: PermissionDecision =
      allow && effective === "timed"
        ? { allow: true, scope: "timed", at: stamp, until: stamp + minutes * 60_000 }
        : allow
          ? { allow: true, scope: effective, at: stamp }
          : { allow: false, scope: effective, at: stamp };
    setResolved(next);
    onDecisionChange?.(next);
  };

  const revoke = () => {
    setResolved(null);
    onDecisionChange?.(null);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (finished) return;
    if (event.key === "Escape") {
      event.preventDefault();
      settle(false);
      return;
    }
    if (event.key === "Enter") {
      if (
        event.target instanceof Element &&
        event.target.closest(".ui-prc__btn, .ui-prc__ghost, .ui-prc__more")
      ) {
        return;
      }
      event.preventDefault();
      settle(true);
      return;
    }
  };

  const granted = expiresAt !== undefined && current ? expiresAt - current.at : 0;
  const statusLabel =
    kind === "expired"
      ? "Access expired"
      : kind === "allowed"
        ? current?.scope === "once"
          ? "Allowed once"
          : current?.scope === "timed"
            ? granted > 0
              ? `Allowed for ${durationWords(Math.round(granted / MINUTE))}`
              : "Allowed"
            : "Always allowed"
        : "Denied";
  const startedAt = current && Number.isFinite(current.at) ? current.at : stamp;
  const statusNote =
    kind === "expired"
      ? `${name} will ask again`
      : kind === "allowed"
        ? current?.scope === "timed"
          ? expiresAt === undefined
            ? "No end time given"
            : `${leftText(expiresAt - stamp)} · until ${timeText(expiresAt, stamp)}`
          : current?.scope === "once"
            ? `At ${timeText(startedAt, stamp)} · it won't carry over`
            : `${name} won't ask for this again`
        : `${name} was told and won't do it`;
  const ghostLabel =
    current?.allow && kind !== "expired" && current.scope !== "once"
      ? "Revoke"
      : kind === "expired"
        ? "Ask again"
        : "Change";

  return (
    <div className={cn("ui-prc", className)} data-risk={risk} data-state={kind}>
      <div
        className="ui-prc__card"
        role={finished ? undefined : "dialog"}
        aria-labelledby={finished ? undefined : `${uid}-title`}
        aria-describedby={finished || !reason ? undefined : `${uid}-why`}
        onKeyDown={onKeyDown}
      >
        {finished && current ? (
          <div className="ui-prc__result" data-kind={kind} role="status">
            <span className="ui-prc__result-icon">
              {kind === "denied" ? CROSS_ICON : kind === "expired" ? CLOCK_ICON : CHECK_ICON}
            </span>
            <span className="ui-prc__result-text">
              <span className="ui-prc__result-head" title={`${statusLabel} · ${action}`}>
                {statusLabel}
                <span className="ui-prc__result-action">
                  {" · "}
                  <span dir="auto">{action}</span>
                </span>
              </span>
              <span className="ui-prc__result-note" title={statusNote}>
                {statusNote}
              </span>
            </span>
            <Button unstyled type="button" className="ui-prc__ghost" onClick={revoke}>
              {ghostLabel}
            </Button>
            {kind === "allowed" && expiresAt !== undefined && left > 0 ? (
              <span className="ui-prc__drain" aria-hidden="true">
                <span style={{ transform: `scaleX(${Math.max(0, Math.min(1, left / total))})` }} />
              </span>
            ) : null}
          </div>
        ) : (
          <div className="ui-prc__ask">
            <div className="ui-prc__body">
              <header className="ui-prc__head">
                <span
                  className="ui-prc__avatar"
                  data-logo={agent.avatar ? "" : undefined}
                  aria-hidden="true"
                >
                  {typeof agent.avatar === "string" && /^(https?:|data:|\/)/.test(agent.avatar) ? (
                    <img src={agent.avatar} alt="" width={16} height={16} />
                  ) : (
                    (agent.avatar ?? (initials(name) || "AI"))
                  )}
                </span>
                <span className="ui-prc__heading">
                  <span className="ui-prc__title" id={`${uid}-title`}>
                    <b dir="auto">{name}</b>
                    {` wants to `}
                    <b dir="auto">{action}</b>
                  </span>
                  {where ? (
                    <span className="ui-prc__sub" title={where}>
                      {toolIcon ? (
                        <span className="ui-prc__tool" aria-hidden="true">
                          {toolIcon}
                        </span>
                      ) : null}
                      <span className="ui-prc__sub-text" dir="auto">
                        {where}
                      </span>
                    </span>
                  ) : null}
                </span>
                {risk !== "safe" ? (
                  <span className="ui-prc__risk" data-risk={risk}>
                    {RISK_ICON}
                    {risk === "destructive" ? "Destructive" : "Risky"}
                  </span>
                ) : null}
              </header>

              {reason ? (
                <p className="ui-prc__why" id={`${uid}-why`} dir="auto">
                  {reason}
                </p>
              ) : null}

              {rows.length > 0 ? (
                <section
                  className="ui-prc__preview"
                  aria-labelledby={`${uid}-what`}
                  data-open={expanded ? "" : undefined}
                >
                  <h4 className="ui-prc__label" id={`${uid}-what`}>
                    <span className="ui-prc__label-text" dir="auto">
                      {previewTitle}
                    </span>
                    <span className="ui-prc__count">{rows.length}</span>
                  </h4>
                  <ul className="ui-prc__list">
                    {visible.map((row, index) => (
                      <li
                        className="ui-prc__item"
                        key={`${row.id}#${row.label}`}
                        style={{ animationDelay: `${Math.min(index, 12) * 40}ms` }}
                      >
                        <span className="ui-prc__item-icon">{row.icon ?? FILE_ICON}</span>
                        <span className="ui-prc__item-label" dir="auto" title={row.label}>
                          {row.label}
                        </span>
                        {row.meta ? (
                          <span className="ui-prc__item-meta">
                            {metaParts(row.meta).map(({ key, part }, at) => (
                              <Fragment key={key}>
                                {at > 0 ? " " : null}
                                <span
                                  style={
                                    part.startsWith("+")
                                      ? { color: "var(--ui-prc-ok-fg, var(--ui-pr-ok-fg))" }
                                      : /^[−-]/.test(part)
                                        ? {
                                            color:
                                              "var(--ui-prc-danger-fg, var(--ui-pr-danger-fg))",
                                          }
                                        : undefined
                                  }
                                >
                                  {part}
                                </span>
                              </Fragment>
                            ))}
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                  {(rest > 0 || expanded) && rows.length > limit ? (
                    <Button
                      unstyled
                      type="button"
                      className="ui-prc__more"
                      aria-expanded={expanded}
                      onClick={() => setExpanded((open) => !open)}
                    >
                      {expanded ? "Show less" : `${rest} more`}
                    </Button>
                  ) : null}
                </section>
              ) : null}
            </div>

            <div className="ui-prc__answer">
              {choices.length > 1 ? (
                <RadioGroup
                  unstyled
                  className="ui-prc__scopes"
                  aria-label="How long"
                  value={effective}
                  onValueChange={(next) => {
                    if (next === "once" || next === "timed" || next === "always") chooseScope(next);
                  }}
                >
                  {choices.map((choice) => (
                    <RadioGroupItem
                      unstyled
                      key={choice}
                      value={choice}
                      className="ui-prc__scope"
                      data-scope={choice}
                      render={(props) => (
                        <Button unstyled {...props}>
                          {scopeChoice(choice, minutes)}
                        </Button>
                      )}
                    />
                  ))}
                </RadioGroup>
              ) : null}
              {risk === "destructive" &&
              (scopes ?? ["once", "timed", "always"]).includes("always") ? (
                <p className="ui-prc__hint">
                  Destructive actions can&rsquo;t be allowed for always
                </p>
              ) : null}
              <div className="ui-prc__buttons">
                <Button
                  unstyled
                  type="button"
                  className="ui-prc__btn"
                  onClick={() => settle(false)}
                >
                  Deny
                  <kbd className="ui-prc__kbd">Esc</kbd>
                </Button>
                <Button
                  unstyled
                  type="button"
                  className="ui-prc__btn ui-prc__btn--primary"
                  onClick={() => settle(true)}
                >
                  <span className="ui-prc__btn-label" key={effective}>
                    {scopeLabel(effective, minutes)}
                  </span>
                  <kbd className="ui-prc__kbd">↵</kbd>
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
