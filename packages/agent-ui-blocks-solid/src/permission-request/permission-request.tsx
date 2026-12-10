import { For, Show, createMemo, createSignal, createUniqueId, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useNow } from "../lib/now";
import "@danzatsu/agent-ui-core/css/permission-request/permission-request.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { RadioGroup, RadioGroupItem } from "@danzatsu/agent-ui-solid/radio-group";

export type PermissionRisk = "safe" | "risky" | "destructive";
export type PermissionScope = "once" | "timed" | "always";

export interface PermissionAgent {
  name: string;
  model?: string;
  avatar?: JSX.Element | string;
}

export interface PermissionPreview {
  id: string;
  label: string;
  meta?: string;
  icon?: JSX.Element;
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
  toolIcon?: JSX.Element;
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
function RiskIcon(): JSX.Element {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M13.9248 21H10.0752C5.44476 21 3.12955 21 2.27636 19.4939C1.42317 17.9879 2.60736 15.9914 4.97574 11.9985L6.90057 8.75333C9.17559 4.91778 10.3131 3 12 3C13.6869 3 14.8244 4.91777 17.0994 8.75332L19.0243 11.9985C21.3926 15.9914 22.5768 17.9879 21.7236 19.4939C20.8704 21 18.5552 21 13.9248 21Z"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.5"
      />
      <path
        d="M12 9V13"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.5"
      />
      <path
        d="M12.125 16.75H12M12.25 16.75C12.25 16.8881 12.1381 17 12 17C11.8619 17 11.75 16.8881 11.75 16.75C11.75 16.6119 11.8619 16.5 12 16.5C12.1381 16.5 12.25 16.6119 12.25 16.75Z"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.5"
      />
    </svg>
  );
}

/** Hugeicons Free (MIT) — file. */
function FileIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 12.0001V8.00008C4 5.17166 4 3.75744 4.87868 2.87876C5.75736 2.00008 7.17157 2.00008 10 2.00008H14C16.8284 2.00008 18.2426 2.00008 19.1213 2.87876C20 3.75744 20 5.17166 20 8.00008V16.0001C20 18.8285 20 20.2427 19.1213 21.1214C18.2426 22.0001 16.8284 22.0001 14 22.0001H10C7.17157 22.0001 5.75736 22.0001 4.87868 21.1214C4 20.2427 4 18.8285 4 16.0001V12.0001Z"
        stroke="currentColor"
        stroke-width="1.5"
      />
      <path
        d="M8 7H16M8 12H16M8 17H12"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-width="1.5"
      />
    </svg>
  );
}

/** Hugeicons Free (MIT) — checkmark. */
function CheckIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M4 12.5L9 17.5L20 6.5"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      />
    </svg>
  );
}

/** Hugeicons Free (MIT) — cancel. */
function CrossIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M18 6L6 18M6 6L18 18"
        stroke="currentColor"
        stroke-linecap="round"
        stroke-linejoin="round"
        stroke-width="1.8"
      />
    </svg>
  );
}

/** Hugeicons Free (MIT) — clock. */
function ClockIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6" />
      <path d="M12 7V12L15 14" stroke="currentColor" stroke-linecap="round" stroke-width="1.6" />
    </svg>
  );
}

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

export function PermissionRequest(props: PermissionRequestProps): JSX.Element {
  const uid = createUniqueId();
  const [picked, setPicked] = createSignal<PermissionScope | null>(null);
  const [resolved, setResolved] = createSignal<PermissionDecision | null>(
    untrack(() => props.defaultDecision ?? null),
  );
  const [expanded, setExpanded] = createSignal(false);

  const risk = (): PermissionRisk => props.risk ?? "risky";
  const current = (): PermissionDecision | null | undefined =>
    props.decision === undefined ? resolved() : props.decision;
  const choices = createMemo(() => allowedScopes(risk(), props.scopes));
  const chosenScope = (): PermissionScope =>
    props.scope ?? picked() ?? props.defaultScope ?? "once";
  const effective = (): PermissionScope => {
    const chosen = chosenScope();
    return choices().includes(chosen) ? chosen : (choices()[0] ?? "once");
  };

  const minutes = (): number => {
    const value = props.duration ?? 60;
    return value > 0 ? Math.max(1, Math.round(value)) : 60;
  };
  const limit = (): number => {
    const value = props.previewLimit ?? 3;
    return value >= 0 ? Math.floor(value) : 3;
  };

  // The chunk only ticks while a timed grant runs and no fixed clock came in.
  const clock = useNow(
    () =>
      props.now === undefined &&
      current()?.allow === true &&
      current()?.scope === "timed" &&
      typeof current()?.until === "number",
    () => props.now,
  );
  const stamp = (): number => props.now ?? clock();

  const expiresAt = (): number | undefined => current()?.until;
  const left = (): number => {
    const until = expiresAt();
    return until !== undefined ? Math.max(0, until - stamp()) : 0;
  };
  const expired = (): boolean => {
    const until = expiresAt();
    return current()?.allow === true && until !== undefined && stamp() >= until;
  };
  const kind = (): "pending" | "allowed" | "denied" | "expired" => {
    const decision = current();
    if (!decision) return "pending";
    if (!decision.allow) return "denied";
    if (expired()) return "expired";
    return "allowed";
  };

  const finished = (): boolean => {
    const decision = current();
    return decision !== null && decision !== undefined && kind() !== "pending";
  };
  const total = (): number => {
    const until = expiresAt();
    const decision = current();
    return until !== undefined && decision ? Math.max(1, until - decision.at) : 1;
  };

  const rows = (): PermissionPreview[] => props.preview ?? [];
  const visible = (): PermissionPreview[] => {
    const all = rows();
    return expanded() ? all : all.slice(0, limit());
  };
  const rest = (): number => rows().length - visible().length;
  const where = (): string | undefined => props.target ?? props.agent.model;
  const name = (): string => props.agent.name.trim() || "Agent";

  const chooseScope = (next: PermissionScope) => {
    setPicked(() => next);
    props.onScopeChange?.(next);
  };

  const settle = (allow: boolean) => {
    const at = stamp();
    const choice = effective();
    const next: PermissionDecision =
      allow && choice === "timed"
        ? { allow: true, scope: "timed", at, until: at + minutes() * 60_000 }
        : allow
          ? { allow: true, scope: choice, at }
          : { allow: false, scope: choice, at };
    setResolved(() => next);
    props.onDecisionChange?.(next);
  };

  const revoke = () => {
    setResolved(() => null);
    props.onDecisionChange?.(null);
  };

  const onKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }) => {
    if (finished()) return;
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

  const granted = (): number => {
    const until = expiresAt();
    const decision = current();
    return until !== undefined && decision ? until - decision.at : 0;
  };
  const statusLabel = (): string => {
    if (kind() === "expired") return "Access expired";
    if (kind() === "allowed") {
      const decision = current();
      if (decision?.scope === "once") return "Allowed once";
      if (decision?.scope === "timed") {
        return granted() > 0
          ? `Allowed for ${durationWords(Math.round(granted() / MINUTE))}`
          : "Allowed";
      }
      return "Always allowed";
    }
    return "Denied";
  };
  const startedAt = (): number => {
    const decision = current();
    return decision && Number.isFinite(decision.at) ? decision.at : stamp();
  };
  const statusNote = (): string => {
    const decision = current();
    if (kind() === "expired") return `${name()} will ask again`;
    if (kind() === "allowed") {
      const until = expiresAt();
      if (decision?.scope === "timed") {
        return until === undefined
          ? "No end time given"
          : `${leftText(until - stamp())} · until ${timeText(until, stamp())}`;
      }
      if (decision?.scope === "once") {
        return `At ${timeText(startedAt(), stamp())} · it won't carry over`;
      }
      return `${name()} won't ask for this again`;
    }
    return `${name()} was told and won't do it`;
  };
  const ghostLabel = (): string => {
    const decision = current();
    return decision?.allow && kind() !== "expired" && decision.scope !== "once"
      ? "Revoke"
      : kind() === "expired"
        ? "Ask again"
        : "Change";
  };

  return (
    <div class={cn("ui-prc", props.className)} data-risk={risk()} data-state={kind()}>
      <div
        class="ui-prc__card"
        role={finished() ? undefined : "dialog"}
        aria-labelledby={finished() ? undefined : `${uid}-title`}
        aria-describedby={finished() || !props.reason ? undefined : `${uid}-why`}
        onKeyDown={onKeyDown}
      >
        <Show when={finished() && current()} keyed>
          {(_decision) => (
            <div class="ui-prc__result" data-kind={kind()} role="status">
              <span class="ui-prc__result-icon">
                {kind() === "denied" ? (
                  <CrossIcon />
                ) : kind() === "expired" ? (
                  <ClockIcon />
                ) : (
                  <CheckIcon />
                )}
              </span>
              <span class="ui-prc__result-text">
                <span class="ui-prc__result-head" title={`${statusLabel()} · ${props.action}`}>
                  {statusLabel()}
                  <span class="ui-prc__result-action">
                    {" · "}
                    <span dir="auto">{props.action}</span>
                  </span>
                </span>
                <span class="ui-prc__result-note" title={statusNote()}>
                  {statusNote()}
                </span>
              </span>
              <Button unstyled type="button" class="ui-prc__ghost" onClick={revoke}>
                {ghostLabel()}
              </Button>
              <Show when={kind() === "allowed" && expiresAt() !== undefined && left() > 0}>
                <span class="ui-prc__drain" aria-hidden="true">
                  <span
                    style={{
                      transform: `scaleX(${Math.max(0, Math.min(1, left() / total()))})`,
                    }}
                  />
                </span>
              </Show>
            </div>
          )}
        </Show>

        <Show when={!finished()}>
          <div class="ui-prc__ask">
            <div class="ui-prc__body">
              <header class="ui-prc__head">
                <span
                  class="ui-prc__avatar"
                  data-logo={props.agent.avatar ? "" : undefined}
                  aria-hidden="true"
                >
                  {typeof props.agent.avatar === "string" &&
                  /^(https?:|data:|\/)/.test(props.agent.avatar) ? (
                    <img src={props.agent.avatar} alt="" width={16} height={16} />
                  ) : (
                    (props.agent.avatar ?? (initials(name()) || "AI"))
                  )}
                </span>
                <span class="ui-prc__heading">
                  <span class="ui-prc__title" id={`${uid}-title`}>
                    <b dir="auto">{name()}</b>
                    {` wants to `}
                    <b dir="auto">{props.action}</b>
                  </span>
                  <Show when={where()}>
                    {(place) => (
                      <span class="ui-prc__sub" title={place()}>
                        {props.toolIcon ? (
                          <span class="ui-prc__tool" aria-hidden="true">
                            {props.toolIcon}
                          </span>
                        ) : null}
                        <span class="ui-prc__sub-text" dir="auto">
                          {place()}
                        </span>
                      </span>
                    )}
                  </Show>
                </span>
                <Show when={risk() !== "safe"}>
                  <span class="ui-prc__risk" data-risk={risk()}>
                    <RiskIcon />
                    {risk() === "destructive" ? "Destructive" : "Risky"}
                  </span>
                </Show>
              </header>

              <Show when={props.reason}>
                {(why) => (
                  <p class="ui-prc__why" id={`${uid}-why`} dir="auto">
                    {why()}
                  </p>
                )}
              </Show>

              <Show when={rows().length > 0}>
                <section
                  class="ui-prc__preview"
                  aria-labelledby={`${uid}-what`}
                  data-open={expanded() ? "" : undefined}
                >
                  <h4 class="ui-prc__label" id={`${uid}-what`}>
                    <span class="ui-prc__label-text" dir="auto">
                      {props.previewTitle ?? "What will happen"}
                    </span>
                    <span class="ui-prc__count">{rows().length}</span>
                  </h4>
                  <ul class="ui-prc__list">
                    <For each={visible()}>
                      {(row, index) => (
                        <li
                          class="ui-prc__item"
                          style={{ "animation-delay": `${Math.min(index(), 12) * 40}ms` }}
                        >
                          <span class="ui-prc__item-icon">{row.icon ?? <FileIcon />}</span>
                          <span class="ui-prc__item-label" dir="auto" title={row.label}>
                            {row.label}
                          </span>
                          <Show when={row.meta}>
                            {(meta) => (
                              <span class="ui-prc__item-meta">
                                <For each={metaParts(meta())}>
                                  {(entry, at) => (
                                    <>
                                      {at() > 0 ? " " : null}
                                      <span
                                        style={
                                          entry.part.startsWith("+")
                                            ? {
                                                color: "var(--ui-prc-ok-fg, var(--ui-pr-ok-fg))",
                                              }
                                            : /^[−-]/.test(entry.part)
                                              ? {
                                                  color:
                                                    "var(--ui-prc-danger-fg, var(--ui-pr-danger-fg))",
                                                }
                                              : undefined
                                        }
                                      >
                                        {entry.part}
                                      </span>
                                    </>
                                  )}
                                </For>
                              </span>
                            )}
                          </Show>
                        </li>
                      )}
                    </For>
                  </ul>
                  <Show when={(rest() > 0 || expanded()) && rows().length > limit()}>
                    <Button
                      unstyled
                      type="button"
                      class="ui-prc__more"
                      aria-expanded={expanded() ? "true" : "false"}
                      onClick={() => setExpanded((open) => !open)}
                    >
                      {expanded() ? "Show less" : `${rest()} more`}
                    </Button>
                  </Show>
                </section>
              </Show>
            </div>

            <div class="ui-prc__answer">
              <Show when={choices().length > 1}>
                <RadioGroup
                  unstyled
                  class="ui-prc__scopes"
                  aria-label="How long"
                  value={effective()}
                  onValueChange={(next) => {
                    if (next === "once" || next === "timed" || next === "always") chooseScope(next);
                  }}
                >
                  <For each={choices()} keyed={(choice) => choice}>
                    {(choice) => (
                      <RadioGroupItem
                        unstyled
                        value={choice()}
                        class="ui-prc__scope"
                        data-scope={choice()}
                        render={(radioProps) => (
                          <Button unstyled {...radioProps}>
                            {scopeChoice(choice(), minutes())}
                          </Button>
                        )}
                      />
                    )}
                  </For>
                </RadioGroup>
              </Show>
              <Show
                when={
                  risk() === "destructive" &&
                  (props.scopes ?? ["once", "timed", "always"]).includes("always")
                }
              >
                <p class="ui-prc__hint">Destructive actions can’t be allowed for always</p>
              </Show>
              <div class="ui-prc__buttons">
                <Button unstyled type="button" class="ui-prc__btn" onClick={() => settle(false)}>
                  Deny
                  <kbd class="ui-prc__kbd">Esc</kbd>
                </Button>
                <Button
                  unstyled
                  type="button"
                  class="ui-prc__btn ui-prc__btn--primary"
                  onClick={() => settle(true)}
                >
                  <Show when={effective()} keyed>
                    {(choice) => (
                      <span class="ui-prc__btn-label">{scopeLabel(choice, minutes())}</span>
                    )}
                  </Show>
                  <kbd class="ui-prc__kbd">↵</kbd>
                </Button>
              </div>
            </div>
          </div>
        </Show>
      </div>
    </div>
  );
}
