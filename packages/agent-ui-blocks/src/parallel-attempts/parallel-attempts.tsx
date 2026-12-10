"use client";

import { useId, useState } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { renderCostDefault, formatCount } from "@danzatsu/agent-ui-core/lib/format";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/parallel-attempts/parallel-attempts.css";
import { Button } from "@danzatsu/agent-ui/button";

export type AttemptStatus = "running" | "done" | "failed";

export interface Attempt {
  id: string;
  name: string;
  approach: string;
  model?: string;
  icon?: React.ReactNode;
  status: AttemptStatus;
  progress?: number;
  step?: string;
  score?: number;
  note?: string;
  took?: number;
  cost?: number;
}

export interface ParallelAttemptsProps {
  attempts: Attempt[];
  task?: string;
  picked?: string | null;
  onPick?: (attempt: Attempt) => void;
  renderCost?: (amount: number) => string;
  title?: string;
  className?: string;
}

const STATUS_WORD: Record<AttemptStatus, string> = {
  running: "Running",
  done: "Done",
  failed: "Failed",
};

function spanOf(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))}ms`;
  if (ms < 10_000) return `${(ms / 1000).toFixed(1)}s`;
  const total = Math.round(ms / 1000);
  if (total < 60) return `${total}s`;
  const minutes = Math.floor(total / 60);
  if (minutes < 60) return `${minutes}m ${String(total % 60).padStart(2, "0")}s`;
  const hours = Math.floor(minutes / 60);
  return hours < 24
    ? `${hours}h ${String(minutes % 60).padStart(2, "0")}m`
    : `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

const CHECK_ICON = (
  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <path
      d="M5 14L8.5 17.5L19 6.5"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.4"
    />
  </svg>
);

export function ParallelAttempts({
  attempts,
  task,
  picked,
  onPick,
  renderCost = renderCostDefault,
  title = "Best of N",
  className,
}: ParallelAttemptsProps) {
  const titleId = useId();
  const [own, setOwn] = useState<string | null>(null);
  const finished = attempts.filter((attempt) => attempt.status !== "running");
  const done = attempts.filter((attempt) => attempt.status === "done");
  const best = done.reduce<Attempt | null>(
    (top, attempt) => (top === null || (attempt.score ?? 0) > (top.score ?? 0) ? attempt : top),
    null,
  );
  const allDone = finished.length === attempts.length && attempts.length > 0;
  const chosen = picked === undefined ? (own ?? (allDone ? (best?.id ?? null) : null)) : picked;
  const totalCost = attempts.reduce((sum, attempt) => sum + (attempt.cost ?? 0), 0);
  const pick = (attempt: Attempt): void => {
    if (chosen === attempt.id) return;
    setOwn(attempt.id);
    onPick?.(attempt);
  };

  return (
    <div className={cn("ui-pac", className)}>
      <header className="ui-pac__bar">
        <span className="ui-pac__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="1.5" y="2.5" width="9" height="2.4" rx="1.2" fill="currentColor" />
            <rect
              x="1.5"
              y="6.8"
              width="12"
              height="2.4"
              rx="1.2"
              fill="currentColor"
              opacity="0.55"
            />
            <rect
              x="1.5"
              y="11.1"
              width="6"
              height="2.4"
              rx="1.2"
              fill="currentColor"
              opacity="0.3"
            />
          </svg>
        </span>
        <span className="ui-pac__title" id={titleId} dir="auto">
          {title}
        </span>
        {task ? (
          <span className="ui-pac__task" dir="auto" title={task}>
            {task}
          </span>
        ) : null}
        <span className="ui-pac__sum">
          <span>
            <b>{formatCount(done.length)}</b>
            {` of ${formatCount(attempts.length)} done`}
          </span>
          <span>
            <b>{renderCost(totalCost)}</b>
          </span>
        </span>
      </header>
      <div className="ui-pac__panel" role="radiogroup" aria-labelledby={titleId}>
        {attempts.map((attempt, index) => {
          const isBest = allDone && best !== null && best.id === attempt.id;
          const isPicked = chosen === attempt.id;
          const line =
            attempt.status === "running"
              ? (attempt.step ?? "Working…")
              : (attempt.note ?? STATUS_WORD[attempt.status]);
          const score = attempt.score;
          // A finished attempt's bar is full; a failed one stops where it stopped.
          const bar =
            attempt.status === "done" ? 1 : Math.max(0.03, Math.min(1, attempt.progress ?? 0));
          const meta = [
            Number.isFinite(attempt.took) ? spanOf(attempt.took ?? 0) : "",
            Number.isFinite(attempt.cost) ? renderCost(attempt.cost ?? 0) : "",
          ]
            .filter(Boolean)
            .join(" · ");
          return (
            <div
              key={attempt.id}
              className="ui-pac__row"
              data-status={attempt.status}
              data-picked={isPicked ? "" : undefined}
              data-quiet={allDone && chosen !== null && !isPicked ? "" : undefined}
              data-best={isBest ? "" : undefined}
              style={withVars({
                "--i": index,
                "--p": bar,
              })}
            >
              <span className="ui-pac__icon" aria-hidden="true">
                {attempt.icon ?? attempt.name.slice(0, 1)}
              </span>
              <div className="ui-pac__who">
                <span
                  className="ui-pac__name"
                  title={`${attempt.name}${attempt.model ? ` (${attempt.model})` : ""} · ${attempt.approach}`}
                >
                  <span className="ui-pac__name-text" dir="auto">
                    {attempt.name}
                  </span>
                  {attempt.model ? (
                    <span className="ui-pac__model" dir="auto">
                      {attempt.model}
                    </span>
                  ) : null}
                  {attempt.approach ? (
                    <span className="ui-pac__approach" dir="auto">
                      {attempt.approach}
                    </span>
                  ) : null}
                </span>
                {line ? (
                  <span className="ui-pac__line" dir="auto" title={line}>
                    {line}
                  </span>
                ) : null}
              </div>
              <div className="ui-pac__lane" aria-hidden="true">
                <span className="ui-pac__fill" />
              </div>
              <div className="ui-pac__end">
                <span className="ui-pac__score">
                  {attempt.status === "done" ? (
                    <>
                      {score === undefined ? STATUS_WORD.done : Math.round(score)}
                      {isBest ? <span className="ui-pac__best">Best</span> : null}
                    </>
                  ) : attempt.status === "failed" ? (
                    <span className="ui-pac__failed">Failed</span>
                  ) : (
                    <span className="ui-pac__pct">{Math.round(bar * 100)}%</span>
                  )}
                </span>
                <span className="ui-pac__meta-slot">
                  <span
                    className="ui-pac__meta"
                    data-hide={attempt.status === "done" && (isPicked || allDone) ? "" : undefined}
                  >
                    {meta}
                  </span>
                  {attempt.status === "done" && allDone ? (
                    <Button
                      unstyled
                      type="button"
                      role="radio"
                      aria-checked={isPicked}
                      aria-label={`${isPicked ? "Using" : "Use"} ${attempt.name}${
                        score === undefined ? "" : `, score ${Math.round(score)}`
                      }`}
                      className="ui-pac__use"
                      data-on={isPicked ? "" : undefined}
                      onClick={() => pick(attempt)}
                    >
                      {isPicked ? (
                        <>
                          {CHECK_ICON}
                          In use
                        </>
                      ) : (
                        "Use this one"
                      )}
                    </Button>
                  ) : null}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
