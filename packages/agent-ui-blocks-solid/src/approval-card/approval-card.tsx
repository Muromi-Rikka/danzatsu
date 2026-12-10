/* oxlint-disable typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  createEffect,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/approval-card/approval-card.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Checkbox } from "@danzatsu/agent-ui-solid/checkbox";

export type ApprovalStatus = "pending" | "approved" | "denied";
export type ApprovalRisk = "low" | "medium" | "high";
export type ApprovalDenyReason = "user" | "timeout";

export interface ApprovalDetail {
  label: string;
  value: JSX.Element;
}

export interface ApprovalCardProps {
  title: string;
  description?: JSX.Element;
  risk?: ApprovalRisk;
  icon?: JSX.Element;
  details?: ApprovalDetail[];
  preview?: JSX.Element;
  children?: JSX.Element;
  status?: ApprovalStatus;
  defaultStatus?: ApprovalStatus;
  onApprove?: (options: { always: boolean }) => void | Promise<void>;
  onDeny?: (options: { reason: ApprovalDenyReason }) => void;
  onEdit?: () => void;
  expiresIn?: number;
  onExpire?: () => void;
  allowAlways?: boolean;
  alwaysLabel?: string;
  approveLabel?: string;
  denyLabel?: string;
  editLabel?: string;
  shortcuts?: boolean;
  label?: JSX.Element;
  actions?: "tray" | "card";
  className?: string;
}

const RISK_WORD: Record<ApprovalRisk, string> = { low: "Low", medium: "Medium", high: "High" };

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24">
      <path d="M12 3 5 5.8v5.4c0 4.3 2.9 8.2 7 9.8 4.1-1.6 7-5.5 7-9.8V5.8L12 3Z" />
      <path d="m9.2 12.2 2 2 3.8-4" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path pathLength={1} d="m3.4 8.4 3 3 6.2-6.6" />
    </svg>
  );
}

function CrossIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path pathLength={1} d="m4 4 8 8M12 4l-8 8" />
    </svg>
  );
}

function clockOf(seconds: number) {
  const safe = Math.max(0, seconds);
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

function timeOf(date: Date | null) {
  if (!date) return "";
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

interface CountdownProps {
  seconds: number;
  paused: boolean;
  countdownId: string;
  onDone: () => void;
}

function describeSeconds(seconds: number) {
  const value = Math.max(0, seconds);
  const [amount, unit] =
    value < 120
      ? [value, "second"]
      : value < 7200
        ? [Math.round(value / 60), "minute"]
        : [Math.round(value / 3600), "hour"];
  return `${amount} ${unit}${amount === 1 ? "" : "s"}`;
}

function Countdown(props: CountdownProps): JSX.Element {
  const [left, setLeft] = createSignal(untrack(() => props.seconds));
  let remaining = untrack(() => props.seconds);

  createEffect(
    () => [props.paused] as const,
    ([paused]) => {
      if (paused) return undefined;
      const timer = window.setInterval(() => {
        remaining = Math.max(0, remaining - 1);
        setLeft(() => remaining);
        if (remaining === 0) {
          window.clearInterval(timer);
          props.onDone();
        }
      }, 1000);
      return () => window.clearInterval(timer);
    },
  );

  return (
    <>
      <span
        class="ui-apc__expires"
        data-paused={props.paused ? "" : undefined}
        data-low={left() <= 10 ? "" : undefined}
        aria-hidden="true"
      >
        <svg viewBox="0 0 16 16">
          <circle cx="8" cy="8" r="6" />
          <path d="M8 5v3.2l2 1.3" />
        </svg>
        Expires in {clockOf(left())}
      </span>
      <span class="ui-apc__sr" id={props.countdownId}>
        Expires in {describeSeconds(left())} unless approved. The timer pauses while the card is
        hovered or focused.
      </span>
    </>
  );
}

export function ApprovalCard(props: ApprovalCardProps): JSX.Element {
  const defaultStatus = (): ApprovalStatus => props.defaultStatus ?? "pending";
  const [value, setValue] = createSignal<ApprovalStatus>(
    untrack(() => props.status ?? defaultStatus()),
  );
  const [busy, setBusy] = createSignal(false);
  const [always, setAlways] = createSignal(false);
  const [paused, setPaused] = createSignal(false);
  const [entering, setEntering] = createSignal(false);
  const [leaving, setLeaving] = createSignal(false);
  const [message, setMessage] = createSignal("");
  const [reason, setReason] = createSignal<ApprovalDenyReason>("user");
  const current = (): ApprovalStatus => props.status ?? value();
  const [decidedAt, setDecidedAt] = createSignal<Date | null>(
    untrack(() => (current() === "pending" ? null : new Date())),
  );
  const [mod] = createSignal(/Mac|iPhone|iPad|iPod/.test(navigator.userAgent) ? "⌘" : "Ctrl");
  let rootEl: HTMLDivElement | undefined;
  let resolvedRow: HTMLDivElement | undefined;
  let measured = 0;
  let animating = false;
  const base = createUniqueId();

  const pending = () => current() === "pending";
  let previous: ApprovalStatus = untrack(current);

  const allowAlways = () => (props.allowAlways === undefined ? true : props.allowAlways);
  const shortcuts = () => (props.shortcuts === undefined ? true : props.shortcuts);
  const actions = () => props.actions ?? "tray";
  const details = () => props.details ?? [];
  const shown = () => props.preview ?? props.children;
  const showPending = () => pending() || leaving();

  onSettled(() => {
    const element = rootEl;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      if (!animating) measured = element.offsetHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  });

  createEffect(
    () => [pending()] as const,
    () => {
      const element = rootEl;
      if (!element) return undefined;
      if (!measured) {
        measured = element.offsetHeight;
        return undefined;
      }
      const from = measured;
      element.style.height = "";
      const to = element.offsetHeight;
      if (from === to) return undefined;
      animating = true;
      element.style.height = `${from}px`;
      void element.getBoundingClientRect();
      element.style.height = `${to}px`;
      const timer = window.setTimeout(() => {
        element.style.height = "";
        animating = false;
        measured = element.offsetHeight;
      }, 560);
      return () => {
        window.clearTimeout(timer);
        element.style.height = "";
        animating = false;
      };
    },
  );

  createEffect(
    () => [current(), reason(), props.title] as const,
    ([now, denyReason, title]) => {
      const last = previous;
      previous = now;
      if (last !== "pending" && now === "pending") {
        setLeaving(() => false);
        setEntering(() => true);
        setReason(() => "user");
        setDecidedAt(() => null);
        setMessage(() => "");
        const timer = window.setTimeout(() => setEntering(() => false), 500);
        return () => window.clearTimeout(timer);
      }
      if (last === "pending" && now !== "pending") {
        setEntering(() => false);
        setLeaving(() => true);
        setDecidedAt(() => new Date());
        setMessage(
          `${now === "approved" ? "Approved" : denyReason === "timeout" ? "Expired" : "Denied"}: ${title}`,
        );
        const timer = window.setTimeout(() => setLeaving(() => false), 300);
        return () => window.clearTimeout(timer);
      }
      return undefined;
    },
  );

  const focusResolved = () => {
    const inside = rootEl?.contains(document.activeElement) ?? false;
    window.requestAnimationFrame(() => {
      if (inside) resolvedRow?.focus();
    });
  };

  const approve = async () => {
    if (busy() || !pending()) return;
    setBusy(() => true);
    try {
      await props.onApprove?.({ always: always() });
    } catch {
      setBusy(() => false);
      return;
    }
    setBusy(() => false);
    focusResolved();
    if (props.status === undefined) setValue(() => "approved");
  };

  const deny = (nextReason: ApprovalDenyReason) => {
    if (busy() || !pending()) return;
    setReason(() => nextReason);
    props.onDeny?.({ reason: nextReason });
    focusResolved();
    if (props.status === undefined) setValue(() => "denied");
  };

  const keys = (event: KeyboardEvent & { currentTarget: HTMLDivElement }) => {
    if (busy() || !pending()) return;
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void approve();
      return;
    }
    if (event.defaultPrevented) return;
    if (event.key === "Escape") {
      event.preventDefault();
      deny("user");
    }
  };

  const descriptionId = `${base}-desc`;
  const titleId = `${base}-title`;
  const resolvedId = `${base}-row`;
  const countdownId = `${base}-countdown`;
  const describedBy = () =>
    [
      props.description ? descriptionId : null,
      props.expiresIn !== undefined && pending() ? countdownId : null,
    ]
      .filter(Boolean)
      .join(" ");

  const box = () =>
    allowAlways() ? (
      <label class="ui-apc__always">
        <span class="ui-apc__box">
          <Checkbox
            unstyled
            aria-label={props.alwaysLabel ?? "Always allow this action"}
            checked={always()}
            disabled={busy()}
            onCheckedChange={(checked) => setAlways(checked === true)}
          />
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M4 8.3 6.8 11 12 5.2" />
          </svg>
        </span>
        <span class="ui-apc__always-label">{props.alwaysLabel ?? "Always allow this action"}</span>
      </label>
    ) : null;

  const actionButtons = () => (
    <div class="ui-apc__actions">
      {props.onEdit ? (
        <Button
          unstyled
          type="button"
          class="ui-apc__btn ui-apc__btn--ghost"
          data-pressed={editPressed() ? "" : undefined}
          onPointerDown={() => setEditPressed(true)}
          onPointerUp={() => setEditPressed(false)}
          onPointerLeave={() => setEditPressed(false)}
          onKeyDown={(event) => {
            if (event.key === " " || event.key === "Enter") setEditPressed(true);
          }}
          onKeyUp={() => setEditPressed(false)}
          onFocusOut={() => setEditPressed(false)}
          onClick={() => props.onEdit?.()}
        >
          {props.editLabel ?? "Edit"}
        </Button>
      ) : null}
      <Button
        unstyled
        type="button"
        class="ui-apc__btn ui-apc__btn--quiet ui-apc__deny"
        aria-keyshortcuts="Escape"
        aria-disabled={busy() ? "true" : undefined}
        data-pressed={denyPressed() ? "" : undefined}
        onPointerDown={() => setDenyPressed(true)}
        onPointerUp={() => setDenyPressed(false)}
        onPointerLeave={() => setDenyPressed(false)}
        onKeyDown={(event) => {
          if (event.key === " " || event.key === "Enter") setDenyPressed(true);
        }}
        onKeyUp={() => setDenyPressed(false)}
        onFocusOut={() => setDenyPressed(false)}
        onClick={() => deny("user")}
      >
        {props.denyLabel ?? "Deny"}
        {shortcuts() ? (
          <kbd class="ui-apc__kbd" aria-hidden="true">
            Esc
          </kbd>
        ) : null}
      </Button>
      <Button
        unstyled
        type="button"
        class="ui-apc__btn ui-apc__btn--primary ui-apc__approve"
        aria-keyshortcuts="Meta+Enter Control+Enter"
        aria-disabled={busy() ? "true" : undefined}
        data-pressed={approvePressed() ? "" : undefined}
        onPointerDown={() => setApprovePressed(true)}
        onPointerUp={() => setApprovePressed(false)}
        onPointerLeave={() => setApprovePressed(false)}
        onKeyDown={(event) => {
          if (event.key === " " || event.key === "Enter") setApprovePressed(true);
        }}
        onKeyUp={() => setApprovePressed(false)}
        onFocusOut={() => setApprovePressed(false)}
        onClick={() => void approve()}
      >
        {props.approveLabel ?? "Approve"}
        {busy() ? (
          <svg class="ui-apc__spinner" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="6" />
          </svg>
        ) : shortcuts() ? (
          <kbd class="ui-apc__kbd" aria-hidden="true">
            {mod()} ↵
          </kbd>
        ) : null}
      </Button>
    </div>
  );

  const [editPressed, setEditPressed] = createSignal(false);
  const [denyPressed, setDenyPressed] = createSignal(false);
  const [approvePressed, setApprovePressed] = createSignal(false);

  return (
    <div
      ref={(element) => {
        rootEl = element;
      }}
      class={cn("ui-apc", props.className)}
      role="group"
      aria-labelledby={pending() ? titleId : resolvedId}
      aria-describedby={describedBy() === "" ? undefined : describedBy()}
      aria-busy={busy() ? "true" : undefined}
      data-status={current()}
      data-actions={actions()}
      data-label={props.label !== undefined ? "" : undefined}
      data-busy={busy() ? "" : undefined}
      onKeyDown={keys}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocusIn={() => setPaused(true)}
      onFocusOut={(event) => {
        const next = event.relatedTarget;
        if (!(next instanceof Node) || !event.currentTarget.contains(next)) setPaused(false);
      }}
    >
      {props.label !== undefined ? <p class="ui-apc__label">{props.label}</p> : null}

      <Show when={showPending()}>
        <div
          class="ui-apc__pending"
          data-leaving={leaving() ? "" : undefined}
          data-entering={entering() ? "" : undefined}
        >
          <div class="ui-apc__card">
            <div class="ui-apc__head">
              <span class="ui-apc__icon" aria-hidden="true">
                {props.icon ?? <ShieldIcon />}
              </span>
              <div class="ui-apc__titles">
                <h3 class="ui-apc__title" dir="auto" title={props.title} id={titleId}>
                  {props.title}
                </h3>
                {props.description ? (
                  <p
                    class="ui-apc__desc"
                    dir="auto"
                    title={typeof props.description === "string" ? props.description : undefined}
                    id={descriptionId}
                  >
                    {props.description}
                  </p>
                ) : null}
              </div>
              <Show when={props.risk}>
                {(risk) => (
                  <span class="ui-apc__risk" data-risk={risk()}>
                    <span class="ui-apc__risk-dot" aria-hidden="true" />
                    {RISK_WORD[risk()]}
                    <span class="ui-apc__risk-word"> risk</span>
                  </span>
                )}
              </Show>
            </div>

            <Show when={shown() !== undefined || details().length > 0}>
              <div class="ui-apc__preview">
                {shown() !== undefined ? <div class="ui-apc__custom">{shown()}</div> : null}
                <Show when={details().length > 0}>
                  <dl class="ui-apc__details">
                    <For each={details()}>
                      {(detail) => (
                        <div class="ui-apc__detail">
                          <dt dir="auto" title={detail.label}>
                            {detail.label}
                          </dt>
                          <dd dir="auto">{detail.value}</dd>
                        </div>
                      )}
                    </For>
                  </dl>
                </Show>
              </div>
            </Show>

            {actions() === "tray" ? box() : null}

            {actions() === "card" ? (
              <div class="ui-apc__foot">
                {box()}
                <Show
                  when={
                    props.expiresIn !== undefined && pending()
                      ? `${props.expiresIn}-${props.title}`
                      : undefined
                  }
                  keyed
                >
                  {(_key) => (
                    <Countdown
                      seconds={props.expiresIn as number}
                      paused={paused() || busy()}
                      countdownId={countdownId}
                      onDone={() => {
                        props.onExpire?.();
                        deny("timeout");
                      }}
                    />
                  )}
                </Show>
                {actionButtons()}
              </div>
            ) : null}
          </div>

          {actions() === "tray" ? (
            <div class="ui-apc__foot">
              <Show
                when={
                  props.expiresIn !== undefined && pending()
                    ? `${props.expiresIn}-${props.title}`
                    : undefined
                }
                keyed
              >
                {(_key) => (
                  <Countdown
                    seconds={props.expiresIn as number}
                    paused={paused() || busy()}
                    countdownId={countdownId}
                    onDone={() => {
                      props.onExpire?.();
                      deny("timeout");
                    }}
                  />
                )}
              </Show>
              {actionButtons()}
            </div>
          ) : null}
        </div>
      </Show>

      <Show when={current() !== "pending"}>
        <div
          ref={(element) => {
            resolvedRow = element;
          }}
          class="ui-apc__card ui-apc__resolved"
          data-status={current()}
          tabindex={-1}
          aria-label={`${current() === "approved" ? "Approved" : "Denied"}: ${props.title}`}
        >
          <span class="ui-apc__mark" aria-hidden="true">
            {current() === "approved" ? <CheckIcon /> : <CrossIcon />}
          </span>
          <span class="ui-apc__row-title" id={resolvedId}>
            {props.title}
          </span>
          <span class="ui-apc__row-status">
            {current() === "approved" ? "Approved" : "Denied"}
            {current() === "approved" && always() ? (
              <span class="ui-apc__row-extra"> · Always</span>
            ) : null}
            {decidedAt() !== null ? (
              <span class="ui-apc__row-time"> · {timeOf(decidedAt())}</span>
            ) : null}
          </span>
        </div>
      </Show>

      <span class="ui-apc__sr" role="status" aria-live="polite">
        {message()}
      </span>
    </div>
  );
}
