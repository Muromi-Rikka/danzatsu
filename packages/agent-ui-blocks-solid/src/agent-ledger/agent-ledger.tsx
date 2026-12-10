import { For, Show, createMemo, createSignal, createUniqueId, untrack } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { useNow } from "../lib/now";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/agent-ledger/agent-ledger.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export interface RecordEntry {
  id: string;
  action: string;
  target?: string;
  system: string;
  icon?: JSX.Element;
  at: number;
  change?: [string, string];
  detail?: string;
  reversible?: boolean;
  dependsOn?: string[];
}

export interface AgentLedgerProps {
  entries: RecordEntry[];
  agent?: string;
  now?: number;
  reverted?: string[];
  defaultReverted?: string[];
  onUndo?: (ids: string[]) => void;
  onRedo?: (ids: string[]) => void;
  focusEntry?: string | null;
  title?: string;
  className?: string;
}

const NO_REVERTED: string[] = [];

/** The chunk's clock: "just now", then s/m/h/d, and a short date past 30 days. */
function relTime(at: number, now: number): string {
  const gap = now - at;
  if (gap > -60_000 && gap < 2_592_000_000) {
    const total = Math.max(0, Math.round(gap / 1_000));
    if (total < 10) return "just now";
    if (total < 60) return `${total}s ago`;
    const minutes = Math.floor(total / 60);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    return hours < 24 ? `${hours}h ago` : `${Math.floor(hours / 24)}d ago`;
  }
  const sameYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: sameYear ? undefined : "numeric",
  }).format(at);
}

function dependentsOf(entries: RecordEntry[], id: string): RecordEntry[] {
  const out: RecordEntry[] = [];
  const seen = new Set([id]);
  const queue = [id];
  while (queue.length > 0) {
    const current = queue.shift()!;
    for (const entry of entries) {
      if (seen.has(entry.id) || !entry.dependsOn?.includes(current)) continue;
      seen.add(entry.id);
      out.push(entry);
      queue.push(entry.id);
    }
  }
  return out;
}

function whatOf(entry: RecordEntry): string {
  return entry.target ? `${entry.action} ${entry.target}` : entry.action;
}

export function AgentLedger(props: AgentLedgerProps): JSX.Element {
  const titleId = createUniqueId();
  const [local, setLocal] = useChange<string[]>(() => props.reverted, NO_REVERTED);
  const [pointed, setPointed] = createSignal<string | null>(null);
  const clock = useNow(
    () => true,
    () => props.now,
    15_000,
  );
  const initial = untrack(() => new Set(props.entries.map((entry) => entry.id)));
  const [order, setOrder] = createSignal<Record<string, number>>({});
  const ordered = createMemo(() =>
    [...props.entries].toSorted((left, right) => right.at - left.at),
  );
  const revertedSet = createMemo(() => new Set(local()));
  const active = () => props.focusEntry ?? pointed();
  const title = () => (props.title === undefined ? "Ledger" : props.title);

  const chainOf = (id: string): RecordEntry[] =>
    dependentsOf(props.entries, id).filter((entry) => !revertedSet().has(entry.id));

  const chainKind = createMemo(() => {
    const kinds = new Map<string, "also" | "kept">();
    const activeId = active();
    if (activeId === null) return kinds;
    for (const dependent of chainOf(activeId)) {
      kinds.set(dependent.id, dependent.reversible === false ? "kept" : "also");
    }
    return kinds;
  });

  const undo = (entry: RecordEntry) => {
    const dependents = chainOf(entry.id);
    const ids = [
      entry.id,
      ...dependents.filter((item) => item.reversible !== false).map((item) => item.id),
    ];
    setOrder(() => Object.fromEntries(ids.map((id, index) => [id, index])));
    setLocal([...local(), ...ids.filter((id) => !local().includes(id))]);
    setPointed(null);
    props.onUndo?.(ids);
  };

  const redo = (entry: RecordEntry) => {
    const ids = [
      entry.id,
      ...dependentsOf(props.entries, entry.id)
        .filter((item) => revertedSet().has(item.id))
        .map((item) => item.id),
    ];
    setOrder({});
    setLocal(local().filter((id) => !ids.includes(id)));
    props.onRedo?.(ids);
  };

  return (
    <div class={cn("ui-ldgc", props.className)}>
      <header class="ui-ldgc__bar">
        <span class="ui-ldgc__mark">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect
              x="2"
              y="1.8"
              width="12"
              height="12.4"
              rx="2.6"
              stroke="currentColor"
              stroke-width="1.3"
            />
            <path
              d="M5 5.4h6M5 8h6M5 10.6h3.6"
              stroke="currentColor"
              stroke-width="1.3"
              stroke-linecap="round"
            />
          </svg>
        </span>
        <span class="ui-ldgc__title" id={titleId}>
          {title()}
        </span>
        <Show when={props.agent}>
          <span class="ui-ldgc__agent">{props.agent}</span>
        </Show>
        <span class="ui-ldgc__sum">
          <span>
            <b>{ordered().length}</b>
            {` ${ordered().length === 1 ? "change" : "changes"}`}
          </span>
          <Show when={revertedSet().size > 0}>
            <span class="ui-ldgc__sum-undone">
              <b>{revertedSet().size}</b>
              {` undone`}
            </span>
          </Show>
        </span>
      </header>

      <ol class="ui-ldgc__panel" aria-labelledby={titleId}>
        <For each={ordered()} keyed={(entry) => entry.id}>
          {(entry) => {
            const isReverted = createMemo(() => revertedSet().has(entry().id));
            const reversible = createMemo(() => entry().reversible !== false);
            const preview = createMemo(() => active() === entry().id);
            const kind = createMemo(() => (preview() ? undefined : chainKind().get(entry().id)));
            const dependents = createMemo(() =>
              isReverted() || !reversible() ? 0 : chainOf(entry().id).length,
            );
            const change = createMemo<[string, string] | undefined>(() => {
              const pair = entry().change;
              return pair && (pair[0].trim() || pair[1].trim()) ? pair : undefined;
            });
            const changeTitle = createMemo(() => {
              const pair = change();
              return pair ? `${pair[0]} → ${pair[1]}` : entry().detail;
            });
            const what = createMemo(() => whatOf(entry()));

            return (
              <li
                class="ui-ldgc__row"
                data-initial={initial.has(entry().id) ? "" : undefined}
                data-undone={isReverted() ? "" : undefined}
                data-preview={preview() ? "" : undefined}
                data-chain={kind()}
                style={withVars({ "--o": order()[entry().id] ?? 0 })}
              >
                <span class="ui-ldgc__icon" aria-hidden="true">
                  {entry().icon ?? entry().system.slice(0, 1).toUpperCase()}
                </span>
                <div class="ui-ldgc__main">
                  <span class="ui-ldgc__what" title={what()}>
                    <span class="ui-ldgc__action" dir="auto">
                      {entry().action}
                    </span>
                    <Show when={entry().target}>
                      <span class="ui-ldgc__target" dir="auto">
                        {entry().target}
                      </span>
                    </Show>
                    <span class="ui-ldgc__strike" aria-hidden="true" />
                  </span>
                  <span class="ui-ldgc__change" title={changeTitle()}>
                    <Show
                      when={change()}
                      fallback={
                        <span class="ui-ldgc__detail" dir="auto">
                          {entry().detail}
                        </span>
                      }
                    >
                      {(pair) => (
                        <>
                          <span class="ui-ldgc__before" dir="auto">
                            {pair()[0]}
                          </span>
                          <span class="ui-ldgc__arrow" aria-label="to">
                            →
                          </span>
                          <span class="ui-ldgc__after" dir="auto">
                            {pair()[1]}
                          </span>
                        </>
                      )}
                    </Show>
                  </span>
                </div>
                <div class="ui-ldgc__end">
                  <Show
                    when={kind()}
                    fallback={
                      <>
                        <span
                          class="ui-ldgc__time"
                          data-hide={isReverted() || reversible() ? "" : undefined}
                        >
                          <Show
                            when={isReverted()}
                            fallback={
                              <>
                                {relTime(entry().at, clock())}
                                <span class="ui-ldgc__sys"> · {entry().system}</span>
                              </>
                            }
                          >
                            Undone
                          </Show>
                        </span>
                        <Show when={reversible()}>
                          <Button
                            unstyled
                            type="button"
                            class="ui-ldgc__act"
                            aria-label={
                              isReverted()
                                ? `Redo: ${what()}`
                                : `Undo: ${what()}${
                                    dependents() > 0
                                      ? ` – and ${dependents()} that build on it`
                                      : ""
                                  }`
                            }
                            onMouseEnter={() => setPointed(entry().id)}
                            onMouseLeave={() =>
                              setPointed((current) => (current === entry().id ? null : current))
                            }
                            onFocusIn={() => setPointed(entry().id)}
                            onFocusOut={() =>
                              setPointed((current) => (current === entry().id ? null : current))
                            }
                            onClick={() => (isReverted() ? redo(entry()) : undo(entry()))}
                          >
                            <Show
                              when={isReverted()}
                              fallback={
                                <svg
                                  width="13"
                                  height="13"
                                  viewBox="0 0 24 24"
                                  fill="none"
                                  aria-hidden="true"
                                >
                                  <path
                                    d="M4 7H15C18.3137 7 21 9.68629 21 13C21 16.3137 18.3137 19 15 19H8"
                                    stroke="currentColor"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="1.8"
                                  />
                                  <path
                                    d="M8 3L4 7L8 11"
                                    stroke="currentColor"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="1.8"
                                  />
                                </svg>
                              }
                            >
                              <svg
                                width="13"
                                height="13"
                                viewBox="0 0 24 24"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M20 7H9C5.68629 7 3 9.68629 3 13C3 16.3137 5.68629 19 9 19H16"
                                  stroke="currentColor"
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  stroke-width="1.8"
                                />
                                <path
                                  d="M16 3L20 7L16 11"
                                  stroke="currentColor"
                                  stroke-linecap="round"
                                  stroke-linejoin="round"
                                  stroke-width="1.8"
                                />
                              </svg>
                            </Show>
                            <span class="ui-ldgc__act-label">{isReverted() ? "Redo" : "Undo"}</span>
                          </Button>
                        </Show>
                      </>
                    }
                  >
                    {(chainKindValue) => (
                      <span class="ui-ldgc__flag" data-kind={chainKindValue()}>
                        {chainKindValue() === "kept" ? (
                          <>
                            <svg
                              width="12"
                              height="12"
                              viewBox="0 0 24 24"
                              fill="none"
                              aria-hidden="true"
                            >
                              <path
                                d="M4.26781 18.8447C4.49269 20.515 5.87613 21.8235 7.55966 21.9009C8.97627 21.966 10.4153 22 12 22C13.5847 22 15.0237 21.966 16.4403 21.9009C18.1239 21.8235 19.5073 20.515 19.7322 18.8447C19.879 17.7547 20 16.6376 20 15.5C20 14.3624 19.879 13.2453 19.7322 12.1553C19.5073 10.485 18.1239 9.17649 16.4403 9.09909C15.0237 9.03397 13.5847 9 12 9C10.4153 9 8.97627 9.03397 7.55966 9.09909C5.87613 9.17649 4.49269 10.485 4.26781 12.1553C4.12104 13.2453 4 14.3624 4 15.5C4 16.6376 4.12104 17.7547 4.26781 18.8447Z"
                                stroke="currentColor"
                                stroke-width="1.8"
                              />
                              <path
                                d="M7.5 9V6.5C7.5 4.01472 9.51472 2 12 2C14.4853 2 16.5 4.01472 16.5 6.5V9"
                                stroke="currentColor"
                                stroke-linecap="round"
                                stroke-linejoin="round"
                                stroke-width="1.8"
                              />
                            </svg>
                            Can't undo
                          </>
                        ) : (
                          "Also undone"
                        )}
                      </span>
                    )}
                  </Show>
                </div>
              </li>
            );
          }}
        </For>
      </ol>
    </div>
  );
}
