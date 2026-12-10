/* oxlint-disable oxc/no-map-spread typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { useChange } from "../lib/use-change";
import { Radio as UIRadio, RadioGroup as UIRadioGroup } from "@ui-sdk/solid/radio";
import { Switch as UISwitch } from "@ui-sdk/solid/switch";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/memory-panel/memory-panel.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";
import { Textarea } from "@danzatsu/agent-ui-solid/textarea";

export interface Memory {
  id: string;
  text: string;
  category: string;
  source?: string;
  date?: string;
  paused?: boolean;
}

export interface MemoryPanelProps {
  memories: Memory[];
  onChange?: (memories: Memory[]) => void;
  onAdd?: (memory: Memory) => void;
  onEdit?: (id: string, text: string) => void;
  onPause?: (id: string, paused: boolean) => void;
  onForget?: (id: string) => void;
  onRestore?: (memory: Memory) => void;
  enabled?: boolean;
  defaultEnabled?: boolean;
  onEnabledChange?: (enabled: boolean) => void;
  categories?: string[];
  title?: string;
  maxHeight?: number;
  undoFor?: number;
  addedSource?: string;
  action?: { label: string; onClick: () => void };
  className?: string;
}

const LEAVE_MS = 320;

const today = () =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(Date.now());

const newMemoryId = (count: number) => `mem-${Date.now()}-${count}`;

export function MemoryPanel(props: MemoryPanelProps): JSX.Element {
  const id = createUniqueId();
  const title = () => props.title ?? "Memory";
  const maxHeight = () => (props.maxHeight === undefined ? 360 : props.maxHeight);
  const undoFor = () => (props.undoFor === undefined ? 5000 : props.undoFor);
  const addedSource = () => props.addedSource ?? "You added";

  const [local, setLocal] = createSignal<Memory[]>(
    untrack(() => props.memories.map((memory) => ({ ...memory }))),
  );
  const defaultEnabled = untrack(() =>
    props.defaultEnabled === undefined ? true : props.defaultEnabled,
  );
  const [on, setOn] = useChange<boolean>(
    () => props.enabled,
    defaultEnabled,
    (next) => props.onEnabledChange?.(next),
  );
  const list = (): Memory[] => (props.onChange ? props.memories : local());

  const groups = createMemo(() => {
    const result = [...(props.categories ?? [])];
    for (const memory of list()) {
      if (!result.includes(memory.category)) result.push(memory.category);
    }
    return result;
  });
  const catOptions = createMemo(() => (groups().length > 0 ? groups() : ["General"]));

  const [filterIndex, setFilterIndex] = createSignal<number | null>(null);
  const active = (): number | null => {
    const index = filterIndex();
    return index !== null && index < groups().length ? index : null;
  };
  const [editing, setEditing] = createSignal<string | null>(null);
  const [draft, setDraft] = createSignal("");
  const [adding, setAdding] = createSignal(false);
  const [newText, setNewText] = createSignal("");
  const [newHeight, setNewHeight] = createSignal(20);
  const [addCategory, setAddCategory] = createSignal(untrack(() => catOptions()[0] ?? ""));
  const [query, setQuery] = createSignal("");
  const [searching, setSearching] = createSignal(false);
  const [hot, setHot] = createSignal<string | null>(null);
  const [leaving, setLeaving] = createSignal<Memory | null>(null);
  const [forgotten, setForgotten] = createSignal<{ memory: Memory; index: number } | null>(null);
  const [outNode, setOutNode] = createSignal<JSX.Element>(null);
  const [chipsMore, setChipsMore] = createSignal(false);
  const [catsMore, setCatsMore] = createSignal(false);

  let chipsEl: HTMLDivElement | undefined;
  let catsEl: HTMLDivElement | undefined;
  let panelEl: HTMLDivElement | undefined;
  let leaveTimer: number | undefined;
  let undoWindow: number | undefined;
  let restoredId: string | null = null;
  let editEl: HTMLTextAreaElement | undefined;
  let newEl: HTMLTextAreaElement | undefined;

  const focusIn = (selector: string) => {
    window.requestAnimationFrame(() => {
      panelEl?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    });
  };

  const commit = (next: Memory[]) => {
    if (!props.onChange) setLocal(next);
    props.onChange?.(next);
  };

  onSettled(() => () => {
    window.clearTimeout(leaveTimer);
    window.clearTimeout(undoWindow);
  });

  onSettled(() => {
    const check = () => {
      const chips = chipsEl;
      if (chips) setChipsMore(chips.scrollWidth > chips.clientWidth + 1);
      const cats = catsEl;
      if (cats) setCatsMore(cats.scrollWidth > cats.clientWidth + 1);
    };
    check();
    const observer = new ResizeObserver(check);
    /* Chip labels and selection styling change overflow without resizing the row. */
    const mutations = new MutationObserver(check);
    for (const node of [chipsEl, catsEl]) {
      if (!node) continue;
      observer.observe(node);
      mutations.observe(node, {
        attributes: true,
        characterData: true,
        childList: true,
        subtree: true,
      });
    }
    return () => {
      observer.disconnect();
      mutations.disconnect();
    };
  });

  /* The inline editor and the composer take focus when they open, like autoFocus would. */
  createEffect(
    () => editing(),
    (value) => {
      const field = editEl;
      if (value === null || !field) return;
      field.focus({ preventScroll: true });
      field.setSelectionRange(field.value.length, field.value.length);
    },
  );
  createEffect(
    () => adding(),
    (value) => {
      if (value) newEl?.focus({ preventScroll: true });
    },
  );

  const beginEdit = (memory: Memory) => {
    setAdding(false);
    setEditing(memory.id);
    setDraft(memory.text);
  };

  const cancelEdit = () => {
    const closed = editing();
    setEditing(null);
    setDraft("");
    if (closed !== null) {
      focusIn(`[data-memory="${CSS.escape(closed)}"] [data-act="edit"]`);
    }
  };

  const saveEdit = () => {
    const editingId = editing();
    if (editingId === null) return;
    const text = draft().trim().replace(/\s+/g, " ");
    const current = list().find((memory) => memory.id === editingId);
    setEditing(null);
    setDraft("");
    if (!current || text.length === 0 || text === current.text) return;
    commit(list().map((memory) => (memory.id === current.id ? { ...memory, text } : memory)));
    props.onEdit?.(current.id, text);
    focusIn(`[data-memory="${CSS.escape(current.id)}"] [data-act="edit"]`);
  };

  const saveNew = () => {
    const text = newText().trim().replace(/\s+/g, " ");
    if (text.length === 0) return;
    const memory: Memory = {
      id: newMemoryId(list().length + 1),
      text,
      category: addCategory() || "General",
      source: addedSource(),
      date: today(),
    };
    commit([...list(), memory]);
    props.onAdd?.(memory);
    const currentFilter = active();
    if (currentFilter !== null && groups()[currentFilter] !== memory.category) setFilterIndex(null);
    if (needle() !== "") setQuery("");
    setAdding(false);
    setNewText("");
    setNewHeight(20);
    focusIn(".ui-mpc__add");
  };

  const cancelNew = () => {
    setAdding(false);
    setNewText("");
    setNewHeight(20);
    focusIn(".ui-mpc__add");
  };

  const pause = (memory: Memory) => {
    commit(
      list().map((candidate) =>
        candidate.id === memory.id ? { ...candidate, paused: !memory.paused } : candidate,
      ),
    );
    props.onPause?.(memory.id, !memory.paused);
  };

  const forget = (memory: Memory) => {
    if (leaving()?.id === memory.id) return;
    const index = list().findIndex((candidate) => candidate.id === memory.id);
    props.onForget?.(memory.id);
    setLeaving(memory);
    window.clearTimeout(leaveTimer);
    window.clearTimeout(undoWindow);
    leaveTimer = window.setTimeout(() => {
      commit(list().filter((candidate) => candidate.id !== memory.id));
      setLeaving(null);
      setForgotten({ memory, index });
      undoWindow = window.setTimeout(() => setForgotten(null), undoFor());
    }, LEAVE_MS);
  };

  const restore = () => {
    const gone = forgotten();
    if (!gone) return;
    const next = list().some((memory) => memory.id === gone.memory.id)
      ? list()
      : [...list().slice(0, gone.index), gone.memory, ...list().slice(gone.index)];
    commit(next);
    props.onRestore?.(gone.memory);
    restoredId = gone.memory.id;
    const currentFilter = active();
    if (currentFilter !== null && groups()[currentFilter] !== gone.memory.category)
      setFilterIndex(null);
    window.clearTimeout(undoWindow);
    setForgotten(null);
  };

  const needle = (): string => query().trim().toLowerCase();
  const matches = (memory: Memory): boolean =>
    needle() === "" ||
    memory.text.toLowerCase().includes(needle()) ||
    memory.category.toLowerCase().includes(needle());
  const visibleCount = createMemo(
    () =>
      list().filter(
        (memory) =>
          (active() === null || groups()[active() as number] === memory.category) &&
          matches(memory) &&
          memory.id !== leaving()?.id &&
          memory.id !== forgotten()?.memory.id,
      ).length,
  );
  const total = createMemo(() => list().length);
  const pausedCount = createMemo(() => list().filter((memory) => memory.paused).length);
  const hotMemory = createMemo(() => {
    const hotId = hot();
    return hotId === null ? null : (list().find((memory) => memory.id === hotId) ?? null);
  });

  const caption = createMemo<JSX.Element>(() => {
    const gone = forgotten();
    if (gone) {
      return (
        <span class="ui-mpc__forgot">
          <span class="ui-mpc__flat">Forgot </span>
          <span class="ui-mpc__quote">“{gone.memory.text}”</span>
        </span>
      );
    }
    if (editing() !== null) return "Enter to save · Esc to cancel";
    if (adding()) return "Pick a category · Enter to save";
    const pointed = hotMemory();
    if (pointed) {
      return (
        <>
          <b>{pointed.category || "Other"}</b>
          {" · "}
          {on()
            ? pointed.paused
              ? "paused, not used in answers"
              : "used in answers"
            : "memory is off"}
        </>
      );
    }
    if (!on()) return "Memory is off";
    const count = total();
    const paused = pausedCount();
    return (
      <>
        <b>{count}</b> {count === 1 ? "memory" : "memories"}
        {paused > 0 ? (
          <>
            {" · "}
            {paused} paused
          </>
        ) : null}
      </>
    );
  });
  const captionKey = createMemo(() => {
    const gone = forgotten();
    if (gone) return `f:${gone.memory.id}`;
    if (editing() !== null) return "editing";
    if (adding()) return "adding";
    const pointed = hotMemory();
    if (pointed) return `hot-${pointed.id}-${pointed.paused ? 1 : 0}-${on() ? 1 : 0}`;
    if (!on()) return "off";
    return `c:${total()}-${pausedCount()}`;
  });
  /* The caption crossfades in place: the previous line is kept for one beat, then dropped. */
  let outKey = untrack(captionKey);
  let outVal = untrack(() => caption());
  createEffect(
    () => [captionKey(), caption()] as const,
    ([key, node]) => {
      if (outKey === key) return;
      setOutNode(outVal);
      outKey = key;
      outVal = node;
    },
  );
  createEffect(
    () => outNode(),
    (node) => {
      if (node === null) return;
      const timer = window.setTimeout(() => setOutNode(null), 260);
      return () => window.clearTimeout(timer);
    },
  );

  const linkedCategory = (): string | null => hotMemory()?.category ?? null;
  const chipGroups = createMemo(() =>
    groups().filter((group) => list().some((memory) => memory.category === group)),
  );
  const closeSearch = () => {
    setSearching(false);
    setQuery("");
    focusIn(".ui-mpc__search-open");
  };

  return (
    <div
      ref={(element) => {
        panelEl = element;
      }}
      role="group"
      aria-labelledby={`${id}-title`}
      class={cn("ui-mpc", props.className)}
      style={withVars({ "--ui-mpc-max": `${maxHeight()}px` })}
      data-off={on() ? undefined : ""}
    >
      <div class="ui-mpc__card">
        <div class="ui-mpc__head">
          <span id={`${id}-title`} class="ui-mpc__title" title={title()}>
            {title()}
          </span>
          <span class="ui-mpc__count" aria-hidden="true">
            {total()}
          </span>
          <UISwitch
            checked={on()}
            onCheckedChange={(next) => {
              setOn(next);
            }}
            aria-controls={`${id}-note`}
            render={(partProps) => (
              <Button unstyled {...partProps} type="button" class="ui-mpc__switch" />
            )}
          >
            <span class="ui-mpc__switch-label">Use memory</span>
            <span class="ui-mpc__track" aria-hidden="true">
              <span class="ui-mpc__knob" />
            </span>
          </UISwitch>
        </div>

        <div
          id={`${id}-note`}
          class="ui-mpc__fold"
          data-open={on() ? undefined : ""}
          inert={on() ? "" : undefined}
        >
          <div class="ui-mpc__clip">
            <p class="ui-mpc__note">
              <InfoGlyph solid />
              <span>
                The assistant won't use or save memories in new chats. Nothing here is deleted.
              </span>
            </p>
          </div>
        </div>

        <div class="ui-mpc__filters" data-searching={searching() ? "" : undefined}>
          <UIRadioGroup
            value={active() === null ? "all" : String(active())}
            onValueChange={(next) => {
              setFilterIndex(next === "all" ? null : Number(next));
            }}
            render={(partProps) => (
              <div
                {...partProps}
                ref={(element) => {
                  chipsEl = element;
                }}
                class="ui-mpc__chips"
                aria-label="Category"
                data-more={chipsMore() ? "" : undefined}
                inert={searching() ? "" : undefined}
              />
            )}
          >
            <UIRadio
              value="all"
              render={(partProps) => (
                <Button unstyled {...partProps} type="button" class="ui-mpc__chip" />
              )}
            >
              All
              <span class="ui-mpc__chip-count">{total()}</span>
            </UIRadio>
            <For each={chipGroups()}>
              {(group) => {
                const index = () => groups().indexOf(group);
                return (
                  <UIRadio
                    value={String(index())}
                    render={(partProps) => (
                      <Button
                        unstyled
                        {...partProps}
                        type="button"
                        class="ui-mpc__chip"
                        data-linked={linkedCategory() === group ? "" : undefined}
                      />
                    )}
                  >
                    {group || "Other"}
                    <span class="ui-mpc__chip-count">
                      {list().filter((memory) => memory.category === group).length}
                    </span>
                  </UIRadio>
                );
              }}
            </For>
          </UIRadioGroup>

          <div class="ui-mpc__search" inert={searching() ? undefined : ""}>
            <SearchGlyph />
            <Input
              unstyled
              class="ui-mpc__input"
              placeholder="Search memories"
              aria-label="Search memories"
              type="text"
              value={query()}
              onInput={(event) => setQuery(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.stopPropagation();
                  closeSearch();
                }
              }}
            />
            <Button
              unstyled
              type="button"
              class="ui-mpc__icon"
              aria-label="Close search"
              onClick={closeSearch}
            >
              <CloseGlyph />
            </Button>
          </div>

          <Button
            unstyled
            type="button"
            class="ui-mpc__icon ui-mpc__search-open"
            aria-label="Search memories"
            aria-expanded={searching() ? "true" : "false"}
            onClick={() => {
              setSearching(true);
              focusIn(".ui-mpc__input");
            }}
          >
            <SearchGlyph />
          </Button>
        </div>

        <div class="ui-mpc__list">
          <For each={groups()}>
            {(group) => {
              const groupIndex = () => groups().indexOf(group);
              const open = () => active() === null || active() === groupIndex();
              const items = () => list().filter((memory) => memory.category === group);
              return (
                <section
                  class="ui-mpc__fold"
                  data-open={open() ? "" : undefined}
                  inert={open() ? undefined : ""}
                  aria-label={group || "Other"}
                >
                  <div class="ui-mpc__clip">
                    <h3 class="ui-mpc__group" dir="auto">
                      {group || "Other"}
                    </h3>
                    <ul class="ui-mpc__items">
                      <For each={items()}>
                        {(memory) => {
                          const isLeaving = () => leaving()?.id === memory.id;
                          const gone = () => isLeaving() || forgotten()?.memory.id === memory.id;
                          const rowOpen = () => !gone() && matches(memory);
                          const isEditing = () => editing() === memory.id;
                          let rowEl: HTMLLIElement | undefined;
                          onSettled(() => {
                            if (rowEl && restoredId === memory.id) {
                              restoredId = null;
                              rowEl.scrollIntoView({ block: "nearest" });
                            }
                          });
                          return (
                            <li
                              class="ui-mpc__fold ui-mpc__fold--row"
                              data-open={rowOpen() ? "" : undefined}
                              data-leaving={isLeaving() ? "" : undefined}
                              inert={rowOpen() ? undefined : ""}
                              ref={(element) => {
                                rowEl = element;
                              }}
                            >
                              <div class="ui-mpc__clip">
                                <div
                                  class="ui-mpc__item"
                                  data-memory={memory.id}
                                  data-paused={memory.paused ? "" : undefined}
                                  data-editing={isEditing() ? "" : undefined}
                                  data-hot={hot() === memory.id ? "" : undefined}
                                  onPointerEnter={(event) => {
                                    if (event.pointerType === "mouse") setHot(memory.id);
                                  }}
                                  onFocusIn={() => setHot(memory.id)}
                                  onFocusOut={(event) => {
                                    const next = event.relatedTarget;
                                    if (
                                      !(next instanceof Node) ||
                                      !event.currentTarget.contains(next)
                                    ) {
                                      setHot((current) => (current === memory.id ? null : current));
                                    }
                                  }}
                                >
                                  {isEditing() ? (
                                    <Textarea
                                      unstyled
                                      ref={(element) => {
                                        editEl = element;
                                      }}
                                      class="ui-mpc__edit"
                                      rows={1}
                                      dir="auto"
                                      aria-label="Edit memory"
                                      value={draft()}
                                      onInput={(event) => setDraft(event.currentTarget.value)}
                                      onKeyDown={(event) => {
                                        if (event.key === "Enter" && !event.shiftKey) {
                                          event.preventDefault();
                                          saveEdit();
                                        } else if (event.key === "Escape") {
                                          event.preventDefault();
                                          cancelEdit();
                                        }
                                      }}
                                    />
                                  ) : (
                                    <p class="ui-mpc__text" dir="auto">
                                      {memory.text}
                                    </p>
                                  )}
                                  <div class="ui-mpc__meta">
                                    {memory.source || memory.date ? (
                                      <span class="ui-mpc__source">
                                        {memory.source ? (
                                          <span
                                            class="ui-mpc__source-name"
                                            dir="auto"
                                            title={memory.source}
                                          >
                                            {memory.source}
                                          </span>
                                        ) : null}
                                        {memory.source && memory.date ? (
                                          <span class="ui-mpc__dot">{" · "}</span>
                                        ) : null}
                                        {memory.date ? (
                                          <span class="ui-mpc__date">{memory.date}</span>
                                        ) : null}
                                      </span>
                                    ) : null}
                                    {isEditing() ? (
                                      <span class="ui-mpc__acts ui-mpc__acts--edit">
                                        <Button
                                          unstyled
                                          type="button"
                                          class="ui-mpc__text-btn"
                                          onClick={cancelEdit}
                                        >
                                          Cancel
                                        </Button>
                                        <Button
                                          unstyled
                                          type="button"
                                          class="ui-mpc__text-btn ui-mpc__text-btn--main"
                                          disabled={draft().trim().length === 0}
                                          onClick={saveEdit}
                                        >
                                          Save
                                        </Button>
                                      </span>
                                    ) : (
                                      <>
                                        <span
                                          class="ui-mpc__tag"
                                          aria-hidden={!memory.paused ? "true" : "false"}
                                          data-on={memory.paused ? "" : undefined}
                                        >
                                          Paused
                                        </span>
                                        <span class="ui-mpc__acts">
                                          <Button
                                            unstyled
                                            type="button"
                                            class="ui-mpc__icon"
                                            data-act="edit"
                                            aria-label={`Edit “${memory.text}”`}
                                            title="Edit"
                                            onClick={() => beginEdit(memory)}
                                          >
                                            <EditGlyph />
                                          </Button>
                                          <Button
                                            unstyled
                                            type="button"
                                            class="ui-mpc__icon"
                                            data-act="pause"
                                            aria-label={`${memory.paused ? "Resume" : "Pause"} “${memory.text}”`}
                                            title={memory.paused ? "Resume" : "Pause"}
                                            onClick={() => pause(memory)}
                                          >
                                            <span class="ui-mpc__icon-swap">
                                              {memory.paused ? <PlayGlyph /> : <PauseGlyph />}
                                            </span>
                                          </Button>
                                          <Button
                                            unstyled
                                            type="button"
                                            class="ui-mpc__icon ui-mpc__icon--forget"
                                            data-act="forget"
                                            aria-label={`Forget “${memory.text}”`}
                                            title="Forget"
                                            onClick={() => forget(memory)}
                                          >
                                            <TrashGlyph />
                                          </Button>
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>
                            </li>
                          );
                        }}
                      </For>
                    </ul>
                  </div>
                </section>
              );
            }}
          </For>
          <div
            class="ui-mpc__fold"
            data-open={visibleCount() === 0 ? "" : undefined}
            inert={visibleCount() !== 0 ? "" : undefined}
          >
            <div class="ui-mpc__clip">
              <p class="ui-mpc__empty" dir="auto">
                {total() === 0
                  ? "Nothing remembered yet"
                  : needle() !== ""
                    ? `No memory mentions “${query().trim()}”`
                    : "No memories here"}
              </p>
            </div>
          </div>
        </div>

        <div class="ui-mpc__bottom">
          <div
            class="ui-mpc__fold"
            data-open={adding() ? undefined : ""}
            inert={adding() ? "" : undefined}
          >
            <div class="ui-mpc__clip">
              <Button
                unstyled
                type="button"
                class="ui-mpc__add"
                aria-expanded={adding() ? "true" : "false"}
                aria-controls={`${id}-new`}
                onClick={() => {
                  setAdding(true);
                  setEditing(null);
                  setNewText("");
                  setNewHeight(20);
                  setAddCategory(groups()[active() ?? 0] ?? catOptions()[0] ?? "General");
                }}
              >
                <PlusGlyph />
                New memory
              </Button>
            </div>
          </div>
          <div
            id={`${id}-new`}
            class="ui-mpc__fold"
            data-open={adding() ? "" : undefined}
            inert={adding() ? undefined : ""}
          >
            <div class="ui-mpc__clip">
              <div class="ui-mpc__new">
                <Textarea
                  unstyled
                  ref={(element) => {
                    newEl = element;
                  }}
                  class="ui-mpc__edit ui-mpc__edit--new"
                  rows={1}
                  placeholder="Something the assistant should remember…"
                  dir="auto"
                  aria-label="New memory"
                  style={{ height: `${newHeight()}px` }}
                  value={newText()}
                  onInput={(event) => {
                    setNewText(event.currentTarget.value);
                    setNewHeight(Math.max(20, event.currentTarget.scrollHeight));
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      saveNew();
                    } else if (event.key === "Escape") {
                      event.preventDefault();
                      cancelNew();
                    }
                  }}
                />
                <div class="ui-mpc__new-row">
                  <UIRadioGroup
                    value={String(Math.max(0, catOptions().indexOf(addCategory())))}
                    onValueChange={(next) => {
                      setAddCategory(catOptions()[Number(next)] ?? "");
                    }}
                    render={(partProps) => (
                      <div
                        {...partProps}
                        ref={(element) => {
                          catsEl = element;
                        }}
                        class="ui-mpc__cats"
                        aria-label="Category of the new memory"
                        data-more={catsMore() ? "" : undefined}
                      />
                    )}
                  >
                    <For each={catOptions()}>
                      {(group, index) => (
                        <UIRadio
                          value={String(index())}
                          render={(partProps) => (
                            <Button
                              unstyled
                              {...partProps}
                              type="button"
                              class="ui-mpc__cat"
                              title={group || "Other"}
                            />
                          )}
                        >
                          <span class="ui-mpc__cat-label" dir="auto">
                            {group || "Other"}
                          </span>
                        </UIRadio>
                      )}
                    </For>
                  </UIRadioGroup>
                  <span class="ui-mpc__acts ui-mpc__acts--edit">
                    <Button unstyled type="button" class="ui-mpc__text-btn" onClick={cancelNew}>
                      Cancel
                    </Button>
                    <Button
                      unstyled
                      type="button"
                      class="ui-mpc__text-btn ui-mpc__text-btn--main"
                      disabled={newText().trim().length === 0}
                      onClick={saveNew}
                    >
                      Save
                    </Button>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="ui-mpc__foot">
          <span class="ui-mpc__caption" aria-live="polite">
            <span class="ui-mpc__swap">
              {outNode() ? (
                <span class="ui-mpc__swap-item" data-out="">
                  {outNode()}
                </span>
              ) : null}
              <Show when={captionKey()} keyed>
                {(_key) => <span class="ui-mpc__swap-item">{caption()}</span>}
              </Show>
            </span>
          </span>
          {forgotten() ? (
            <Button
              unstyled
              type="button"
              class="ui-mpc__action ui-mpc__action--undo"
              onClick={restore}
            >
              <UndoGlyph />
              Undo
            </Button>
          ) : props.action ? (
            <Button unstyled type="button" class="ui-mpc__action" onClick={props.action.onClick}>
              <span class="ui-mpc__action-label">{props.action.label}</span>
              <ArrowGlyph />
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Glyph(props: { children: JSX.Element; solid?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      class="ui-mpc__glyph"
      data-solid={props.solid ? "" : undefined}
      aria-hidden="true"
    >
      {props.children}
    </svg>
  );
}

function InfoGlyph(props: { solid?: boolean }) {
  return (
    <Glyph solid={props.solid}>
      <path
        d="M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 5.4a.6.6 0 0 0-.6.6v3.6a.6.6 0 0 0 1.2 0V7.5a.6.6 0 0 0-.6-.6Zm0-2.3a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6Z"
        fill-rule="evenodd"
      />
    </Glyph>
  );
}

function SearchGlyph() {
  return (
    <Glyph>
      <path
        d="M7.2 11.9a4.7 4.7 0 1 0 0-9.4 4.7 4.7 0 0 0 0 9.4ZM10.6 10.6l2.9 2.9"
        fill-rule="evenodd"
      />
    </Glyph>
  );
}

function CloseGlyph() {
  return (
    <Glyph>
      <path d="m4.5 4.5 7 7m0-7-7 7" fill-rule="evenodd" />
    </Glyph>
  );
}

function EditGlyph() {
  return (
    <Glyph>
      <path
        d="M9.8 3.7l2.5 2.5M3 13l.6-3 6.9-6.9a1.4 1.4 0 0 1 2 0l.4.4a1.4 1.4 0 0 1 0 2L6 12.4 3 13Z"
        fill-rule="evenodd"
      />
    </Glyph>
  );
}

function PauseGlyph() {
  return (
    <Glyph solid>
      <path
        d="M4.5 3.5a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9Zm4 0a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9Z"
        fill-rule="evenodd"
      />
    </Glyph>
  );
}

function PlayGlyph() {
  return (
    <Glyph solid>
      <path
        d="M4.8 2.9a.8.8 0 0 1 1.2-.7l7 5.1a.8.8 0 0 1 0 1.4l-7 5.1a.8.8 0 0 1-1.2-.7V2.9Z"
        fill-rule="evenodd"
      />
    </Glyph>
  );
}

function TrashGlyph() {
  return (
    <Glyph>
      <path
        d="M2.5 4.5h11M6.5 4.5V3.2a.7.7 0 0 1 .7-.7h1.6a.7.7 0 0 1 .7.7v1.3M4 4.5l.6 8a1.1 1.1 0 0 0 1.1 1h4.6a1.1 1.1 0 0 0 1.1-1l.6-8M6.8 7.2v3.6M9.2 7.2v3.6"
        fill-rule="evenodd"
      />
    </Glyph>
  );
}

function PlusGlyph() {
  return (
    <Glyph>
      <path d="M8 3.5v9M3.5 8h9" fill-rule="evenodd" />
    </Glyph>
  );
}

function UndoGlyph() {
  return (
    <Glyph>
      <path d="M6.3 3.4 3.1 6.6l3.2 3.2M3.4 6.6h4.9a4.1 4.1 0 0 1 0 8.2H5.6" fill-rule="evenodd" />
    </Glyph>
  );
}

function ArrowGlyph() {
  return (
    <Glyph>
      <path d="M3.5 8h9M9 4.5 12.5 8 9 11.5" fill-rule="evenodd" />
    </Glyph>
  );
}
