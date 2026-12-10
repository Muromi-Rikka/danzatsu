"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/approval-card/approval-card.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Checkbox } from "@danzatsu/agent-ui/checkbox";

export type ApprovalStatus = "pending" | "approved" | "denied";
export type ApprovalRisk = "low" | "medium" | "high";
export type ApprovalDenyReason = "user" | "timeout";

export interface ApprovalDetail {
  label: string;
  value: ReactNode;
}

export interface ApprovalCardProps {
  title: string;
  description?: ReactNode;
  risk?: ApprovalRisk;
  icon?: ReactNode;
  details?: ApprovalDetail[];
  preview?: ReactNode;
  children?: ReactNode;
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
  label?: ReactNode;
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

function Countdown({ seconds, paused, countdownId, onDone }: CountdownProps) {
  const [left, setLeft] = useState(seconds);
  const remaining = useRef(seconds);
  const done = useRef(onDone);

  useEffect(() => {
    done.current = onDone;
  });

  useEffect(() => {
    if (paused) return undefined;
    const timer = window.setInterval(() => {
      remaining.current = Math.max(0, remaining.current - 1);
      setLeft(remaining.current);
      if (remaining.current === 0) {
        window.clearInterval(timer);
        done.current();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paused]);

  return (
    <>
      <span
        className="ui-apc__expires"
        data-paused={paused ? "" : undefined}
        data-low={left <= 10 ? "" : undefined}
        aria-hidden="true"
      >
        <svg viewBox="0 0 16 16">
          <circle cx="8" cy="8" r="6" />
          <path d="M8 5v3.2l2 1.3" />
        </svg>
        Expires in {clockOf(left)}
      </span>
      <span className="ui-apc__sr" id={countdownId}>
        Expires in {describeSeconds(left)} unless approved. The timer pauses while the card is
        hovered or focused.
      </span>
    </>
  );
}

function usePressed() {
  const [pressed, setPressed] = useState(false);
  return {
    "data-pressed": pressed ? "" : undefined,
    onPointerDown: () => setPressed(true),
    onPointerUp: () => setPressed(false),
    onPointerLeave: () => setPressed(false),
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => {
      if (event.key === " " || event.key === "Enter") setPressed(true);
    },
    onKeyUp: () => setPressed(false),
    onBlur: () => setPressed(false),
  };
}

export function ApprovalCard({
  title,
  description,
  risk,
  icon,
  details,
  preview,
  children,
  status,
  defaultStatus = "pending",
  onApprove,
  onDeny,
  onEdit,
  expiresIn,
  onExpire,
  allowAlways = true,
  alwaysLabel = "Always allow this action",
  approveLabel = "Approve",
  denyLabel = "Deny",
  editLabel = "Edit",
  shortcuts = true,
  label,
  actions = "tray",
  className,
}: ApprovalCardProps) {
  const [value, setValue] = useState<ApprovalStatus>(status ?? defaultStatus);
  const [busy, setBusy] = useState(false);
  const [always, setAlways] = useState(false);
  const [paused, setPaused] = useState(false);
  const [entering, setEntering] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [message, setMessage] = useState("");
  const [reason, setReason] = useState<ApprovalDenyReason>("user");
  const [decidedAt, setDecidedAt] = useState<Date | null>(() =>
    (status ?? defaultStatus) === "pending" ? null : new Date(),
  );
  const [mod] = useState(() => (/Mac|iPhone|iPad|iPod/.test(navigator.userAgent) ? "⌘" : "Ctrl"));
  const previous = useRef<ApprovalStatus>(status ?? defaultStatus);
  const root = useRef<HTMLDivElement>(null);
  const resolvedRow = useRef<HTMLDivElement>(null);
  const measured = useRef(0);
  const animating = useRef(false);
  const base = useId();
  const current = status ?? value;
  const pending = current === "pending";

  // The height glide from card to row needs a measured start; the chunk records it with a
  // ResizeObserver and animates only when the measured height actually changed.
  useEffect(() => {
    const element = root.current;
    if (!element || typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(() => {
      if (!animating.current) measured.current = element.offsetHeight;
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return undefined;
    if (!measured.current) {
      measured.current = element.offsetHeight;
      return undefined;
    }
    const from = measured.current;
    element.style.height = "";
    const to = element.offsetHeight;
    if (from === to) return undefined;
    animating.current = true;
    element.style.height = `${from}px`;
    void element.getBoundingClientRect();
    element.style.height = `${to}px`;
    const timer = window.setTimeout(() => {
      element.style.height = "";
      animating.current = false;
      measured.current = element.offsetHeight;
    }, 560);
    return () => {
      window.clearTimeout(timer);
      element.style.height = "";
      animating.current = false;
    };
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- the glide must re-measure when the pending view swaps, but it reads the change through refs rather than the dep.
  }, [pending]);

  useEffect(() => {
    const last = previous.current;
    previous.current = current;
    if (last !== "pending" && current === "pending") {
      setLeaving(false);
      setEntering(true);
      setReason("user");
      setDecidedAt(null);
      setMessage("");
      const timer = window.setTimeout(() => setEntering(false), 500);
      return () => window.clearTimeout(timer);
    }
    if (last === "pending" && current !== "pending") {
      setEntering(false);
      setLeaving(true);
      setDecidedAt(new Date());
      setMessage(
        `${current === "approved" ? "Approved" : reason === "timeout" ? "Expired" : "Denied"}: ${title}`,
      );
      const timer = window.setTimeout(() => setLeaving(false), 300);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [current, reason, title]);

  const focusResolved = () => {
    const inside = root.current?.contains(document.activeElement) ?? false;
    window.requestAnimationFrame(() => {
      if (inside) resolvedRow.current?.focus();
    });
  };

  const approve = async () => {
    if (busy || !pending) return;
    setBusy(true);
    try {
      await onApprove?.({ always });
    } catch {
      setBusy(false);
      return;
    }
    setBusy(false);
    focusResolved();
    if (status === undefined) setValue("approved");
  };

  const deny = (nextReason: ApprovalDenyReason) => {
    if (busy || !pending) return;
    setReason(nextReason);
    onDeny?.({ reason: nextReason });
    focusResolved();
    if (status === undefined) setValue("denied");
  };

  const keys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (busy || !pending) return;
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
  const describedBy = [
    description ? descriptionId : null,
    expiresIn !== undefined && pending ? countdownId : null,
  ]
    .filter(Boolean)
    .join(" ");
  const shown = preview ?? children;
  const showPending = pending || leaving;

  const pressed = usePressed();
  const denyPressed = usePressed();
  const approvePressed = usePressed();

  const box = allowAlways ? (
    <label className="ui-apc__always">
      <span className="ui-apc__box">
        <Checkbox
          unstyled
          aria-label={alwaysLabel}
          checked={always}
          disabled={busy}
          onCheckedChange={(checked) => setAlways(checked === true)}
        />
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 8.3 6.8 11 12 5.2" />
        </svg>
      </span>
      <span className="ui-apc__always-label">{alwaysLabel}</span>
    </label>
  ) : null;

  const actionButtons = (
    <div className="ui-apc__actions">
      {onEdit ? (
        <Button
          unstyled
          type="button"
          className="ui-apc__btn ui-apc__btn--ghost"
          onClick={onEdit}
          {...pressed}
        >
          {editLabel}
        </Button>
      ) : null}
      <Button
        unstyled
        type="button"
        className="ui-apc__btn ui-apc__btn--quiet ui-apc__deny"
        aria-keyshortcuts="Escape"
        aria-disabled={busy ? "true" : undefined}
        onClick={() => deny("user")}
        {...denyPressed}
      >
        {denyLabel}
        {shortcuts ? (
          <kbd className="ui-apc__kbd" aria-hidden="true">
            Esc
          </kbd>
        ) : null}
      </Button>
      <Button
        unstyled
        type="button"
        className="ui-apc__btn ui-apc__btn--primary ui-apc__approve"
        aria-keyshortcuts="Meta+Enter Control+Enter"
        aria-disabled={busy ? "true" : undefined}
        onClick={() => void approve()}
        {...approvePressed}
      >
        {approveLabel}
        {busy ? (
          <svg className="ui-apc__spinner" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="8" cy="8" r="6" />
          </svg>
        ) : shortcuts ? (
          <kbd className="ui-apc__kbd" aria-hidden="true">
            {mod} ↵
          </kbd>
        ) : null}
      </Button>
    </div>
  );

  const countdown =
    expiresIn !== undefined && pending ? (
      <Countdown
        key={`${expiresIn}-${title}`}
        seconds={expiresIn}
        paused={paused || busy}
        countdownId={countdownId}
        onDone={() => {
          onExpire?.();
          deny("timeout");
        }}
      />
    ) : null;

  return (
    <div
      ref={root}
      className={cn("ui-apc", className)}
      role="group"
      aria-labelledby={pending ? titleId : resolvedId}
      aria-describedby={describedBy === "" ? undefined : describedBy}
      aria-busy={busy ? "true" : undefined}
      data-status={current}
      data-actions={actions}
      data-label={label !== undefined ? "" : undefined}
      data-busy={busy ? "" : undefined}
      onKeyDown={keys}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      {label !== undefined ? <p className="ui-apc__label">{label}</p> : null}

      {showPending ? (
        <div
          className="ui-apc__pending"
          data-leaving={leaving ? "" : undefined}
          data-entering={entering ? "" : undefined}
        >
          <div className="ui-apc__card">
            <div className="ui-apc__head">
              <span className="ui-apc__icon" aria-hidden="true">
                {icon ?? <ShieldIcon />}
              </span>
              <div className="ui-apc__titles">
                <h3 className="ui-apc__title" dir="auto" title={title} id={titleId}>
                  {title}
                </h3>
                {description ? (
                  <p
                    className="ui-apc__desc"
                    dir="auto"
                    title={typeof description === "string" ? description : undefined}
                    id={descriptionId}
                  >
                    {description}
                  </p>
                ) : null}
              </div>
              {risk ? (
                <span className="ui-apc__risk" data-risk={risk}>
                  <span className="ui-apc__risk-dot" aria-hidden="true" />
                  {RISK_WORD[risk]}
                  <span className="ui-apc__risk-word"> risk</span>
                </span>
              ) : null}
            </div>

            {shown !== undefined || (details && details.length > 0) ? (
              <div className="ui-apc__preview">
                {shown !== undefined ? <div className="ui-apc__custom">{shown}</div> : null}
                {details && details.length > 0 ? (
                  <dl className="ui-apc__details">
                    {details.map((detail, index) => {
                      // Labels can repeat (e.g. several files), so the slot is part of the key.
                      const detailKey = `${detail.label}:${index}`;
                      return (
                        <div className="ui-apc__detail" key={detailKey}>
                          <dt dir="auto" title={detail.label}>
                            {detail.label}
                          </dt>
                          <dd dir="auto">{detail.value}</dd>
                        </div>
                      );
                    })}
                  </dl>
                ) : null}
              </div>
            ) : null}

            {actions === "tray" ? box : null}

            {actions === "card" ? (
              <div className="ui-apc__foot">
                {box}
                {countdown}
                {actionButtons}
              </div>
            ) : null}
          </div>

          {actions === "tray" ? (
            <div className="ui-apc__foot">
              {countdown}
              {actionButtons}
            </div>
          ) : null}
        </div>
      ) : null}

      {current !== "pending" ? (
        <div
          ref={resolvedRow}
          className="ui-apc__card ui-apc__resolved"
          data-status={current}
          tabIndex={-1}
          aria-label={`${current === "approved" ? "Approved" : "Denied"}: ${title}`}
        >
          <span className="ui-apc__mark" aria-hidden="true">
            {current === "approved" ? <CheckIcon /> : <CrossIcon />}
          </span>
          <span className="ui-apc__row-title" id={resolvedId}>
            {title}
          </span>
          <span className="ui-apc__row-status">
            {current === "approved" ? "Approved" : "Denied"}
            {current === "approved" && always ? (
              <span className="ui-apc__row-extra"> · Always</span>
            ) : null}
            {decidedAt !== null ? (
              <span className="ui-apc__row-time"> · {timeOf(decidedAt)}</span>
            ) : null}
          </span>
        </div>
      ) : null}

      <span className="ui-apc__sr" role="status" aria-live="polite">
        {message}
      </span>
    </div>
  );
}
