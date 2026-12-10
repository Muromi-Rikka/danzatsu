"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { Radio as UIRadio, RadioGroup as UIRadioGroup } from "@ui-sdk/react/radio";
import { Switch as UISwitch } from "@ui-sdk/react/switch";
import { useChange } from "../lib/use-change";
import { withVars } from "../lib/css";
import "@danzatsu/agent-ui-core/css/memory-panel/memory-panel.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Input } from "@danzatsu/agent-ui/input";
import { Textarea } from "@danzatsu/agent-ui/textarea";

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

export function MemoryPanel({
  memories,
  onChange,
  onAdd,
  onEdit,
  onPause,
  onForget,
  onRestore,
  enabled,
  defaultEnabled = true,
  onEnabledChange,
  categories,
  title = "Memory",
  maxHeight = 360,
  undoFor = 5000,
  addedSource = "You added",
  action,
  className,
}: MemoryPanelProps) {
  const id = useId();
  const [local, setLocal] = useState<Memory[]>(() => memories.map((memory) => ({ ...memory })));
  const [on, setOn] = useChange(enabled, defaultEnabled, onEnabledChange);
  const list = onChange ? memories : local;
  const groups = [...(categories ?? [])];
  for (const memory of list) {
    if (!groups.includes(memory.category)) groups.push(memory.category);
  }
  const catOptions = groups.length > 0 ? groups : ["General"];
  const [filterIndex, setFilterIndex] = useState<number | null>(null);
  const active = filterIndex !== null && filterIndex < groups.length ? filterIndex : null;
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState("");
  const [newHeight, setNewHeight] = useState(20);
  const [addCategory, setAddCategory] = useState(catOptions[0] ?? "");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Memory | null>(null);
  const [forgotten, setForgotten] = useState<{ memory: Memory; index: number } | null>(null);
  const [outNode, setOutNode] = useState<ReactNode>(null);
  const [chipsMore, setChipsMore] = useState(false);
  const [catsMore, setCatsMore] = useState(false);
  const chipsRef = useRef<HTMLDivElement>(null);
  const catsRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const leaveTimer = useRef<number | undefined>(undefined);
  const undoWindow = useRef<number | undefined>(undefined);
  const restoredId = useRef<string | null>(null);
  const editRef = useRef<HTMLTextAreaElement>(null);
  const newRef = useRef<HTMLTextAreaElement>(null);

  const focusIn = (selector: string) => {
    window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true });
    });
  };

  const commit = (next: Memory[]) => {
    if (!onChange) setLocal(next);
    onChange?.(next);
  };

  useEffect(
    () => () => {
      window.clearTimeout(leaveTimer.current);
      window.clearTimeout(undoWindow.current);
    },
    [],
  );

  useEffect(() => {
    const check = () => {
      const chips = chipsRef.current;
      if (chips) setChipsMore(chips.scrollWidth > chips.clientWidth + 1);
      const cats = catsRef.current;
      if (cats) setCatsMore(cats.scrollWidth > cats.clientWidth + 1);
    };
    check();
    const observer = new ResizeObserver(check);
    /* Chip labels and selection styling change overflow without resizing the row. */
    const mutations = new MutationObserver(check);
    for (const node of [chipsRef.current, catsRef.current]) {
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
  }, []);

  /* The inline editor and the composer take focus when they open, like autoFocus would. */
  useEffect(() => {
    const field = editRef.current;
    if (editing === null || !field) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
  }, [editing]);
  useEffect(() => {
    if (adding) newRef.current?.focus({ preventScroll: true });
  }, [adding]);

  const beginEdit = (memory: Memory) => {
    setAdding(false);
    setEditing(memory.id);
    setDraft(memory.text);
  };

  const cancelEdit = () => {
    const closed = editing;
    setEditing(null);
    setDraft("");
    if (closed !== null) {
      focusIn(`[data-memory="${CSS.escape(closed)}"] [data-act="edit"]`);
    }
  };

  const saveEdit = () => {
    if (editing === null) return;
    const text = draft.trim().replace(/\s+/g, " ");
    const current = list.find((memory) => memory.id === editing);
    setEditing(null);
    setDraft("");
    if (!current || text.length === 0 || text === current.text) return;
    commit(list.map((memory) => (memory.id === current.id ? { ...memory, text } : memory)));
    onEdit?.(current.id, text);
    focusIn(`[data-memory="${CSS.escape(current.id)}"] [data-act="edit"]`);
  };

  const saveNew = () => {
    const text = newText.trim().replace(/\s+/g, " ");
    if (text.length === 0) return;
    const memory: Memory = {
      id: newMemoryId(list.length + 1),
      text,
      category: addCategory || "General",
      source: addedSource,
      date: today(),
    };
    commit([...list, memory]);
    onAdd?.(memory);
    if (active !== null && groups[active] !== memory.category) setFilterIndex(null);
    if (needle !== "") setQuery("");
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
      list.map((candidate) =>
        candidate.id === memory.id ? { ...candidate, paused: !memory.paused } : candidate,
      ),
    );
    onPause?.(memory.id, !memory.paused);
  };

  const forget = (memory: Memory) => {
    if (leaving?.id === memory.id) return;
    const index = list.findIndex((candidate) => candidate.id === memory.id);
    onForget?.(memory.id);
    setLeaving(memory);
    window.clearTimeout(leaveTimer.current);
    window.clearTimeout(undoWindow.current);
    leaveTimer.current = window.setTimeout(() => {
      commit(list.filter((candidate) => candidate.id !== memory.id));
      setLeaving(null);
      setForgotten({ memory, index });
      undoWindow.current = window.setTimeout(() => setForgotten(null), undoFor);
    }, LEAVE_MS);
  };

  const restore = () => {
    if (!forgotten) return;
    const next = list.some((memory) => memory.id === forgotten.memory.id)
      ? list
      : [...list.slice(0, forgotten.index), forgotten.memory, ...list.slice(forgotten.index)];
    commit(next);
    onRestore?.(forgotten.memory);
    restoredId.current = forgotten.memory.id;
    if (active !== null && groups[active] !== forgotten.memory.category) setFilterIndex(null);
    window.clearTimeout(undoWindow.current);
    setForgotten(null);
  };

  const needle = query.trim().toLowerCase();
  const matches = (memory: Memory) =>
    needle === "" ||
    memory.text.toLowerCase().includes(needle) ||
    memory.category.toLowerCase().includes(needle);
  const visibleCount = list.filter(
    (memory) =>
      (active === null || groups[active] === memory.category) &&
      matches(memory) &&
      memory.id !== leaving?.id &&
      memory.id !== forgotten?.memory.id,
  ).length;
  const total = list.length;
  const pausedCount = list.filter((memory) => memory.paused).length;
  const hotMemory = hot === null ? null : (list.find((memory) => memory.id === hot) ?? null);

  const caption = forgotten ? (
    <span className="ui-mpc__forgot">
      <span className="ui-mpc__flat">Forgot </span>
      <span className="ui-mpc__quote">“{forgotten.memory.text}”</span>
    </span>
  ) : editing !== null ? (
    "Enter to save · Esc to cancel"
  ) : adding ? (
    "Pick a category · Enter to save"
  ) : hotMemory ? (
    <>
      <b>{hotMemory.category || "Other"}</b>
      {" · "}
      {on
        ? hotMemory.paused
          ? "paused, not used in answers"
          : "used in answers"
        : "memory is off"}
    </>
  ) : !on ? (
    "Memory is off"
  ) : (
    <>
      <b>{total}</b> {total === 1 ? "memory" : "memories"}
      {pausedCount > 0 ? (
        <>
          {" · "}
          {pausedCount} paused
        </>
      ) : null}
    </>
  );
  const captionKey = forgotten
    ? `f:${forgotten.memory.id}`
    : editing !== null
      ? "editing"
      : adding
        ? "adding"
        : hotMemory
          ? `hot-${hotMemory.id}-${hotMemory.paused ? 1 : 0}-${on ? 1 : 0}`
          : !on
            ? "off"
            : `c:${total}-${pausedCount}`;
  /* The caption crossfades in place: the previous line is kept for one beat, then dropped. */
  const [outSource, setOutSource] = useState({ key: captionKey, node: caption });
  if (outSource.key !== captionKey) {
    setOutNode(outSource.node);
    setOutSource({ key: captionKey, node: caption });
  }
  useEffect(() => {
    if (outNode === null) return undefined;
    const timer = window.setTimeout(() => setOutNode(null), 260);
    return () => window.clearTimeout(timer);
  }, [outNode]);

  const linkedCategory = hotMemory ? hotMemory.category : null;
  const chipGroups = groups.filter((group) => list.some((memory) => memory.category === group));
  const closeSearch = () => {
    setSearching(false);
    setQuery("");
    focusIn(".ui-mpc__search-open");
  };

  return (
    <div
      ref={panelRef}
      role="group"
      aria-labelledby={`${id}-title`}
      className={cn("ui-mpc", className)}
      style={withVars({ "--ui-mpc-max": `${maxHeight}px` })}
      data-off={on ? undefined : ""}
    >
      <div className="ui-mpc__card">
        <div className="ui-mpc__head">
          <span id={`${id}-title`} className="ui-mpc__title" title={title}>
            {title}
          </span>
          <span className="ui-mpc__count" aria-hidden="true">
            {total}
          </span>
          <UISwitch
            checked={on}
            onCheckedChange={setOn}
            aria-controls={`${id}-note`}
            render={<Button unstyled type="button" className="ui-mpc__switch" />}
          >
            <span className="ui-mpc__switch-label">Use memory</span>
            <span className="ui-mpc__track" aria-hidden="true">
              <span className="ui-mpc__knob" />
            </span>
          </UISwitch>
        </div>

        <div id={`${id}-note`} className="ui-mpc__fold" data-open={on ? undefined : ""} inert={on}>
          <div className="ui-mpc__clip">
            <p className="ui-mpc__note">
              <InfoGlyph solid />
              <span>
                The assistant won't use or save memories in new chats. Nothing here is deleted.
              </span>
            </p>
          </div>
        </div>

        <div className="ui-mpc__filters" data-searching={searching ? "" : undefined}>
          <UIRadioGroup
            value={active === null ? "all" : String(active)}
            onValueChange={(next) => {
              setFilterIndex(next === "all" ? null : Number(next));
            }}
            render={
              <div
                ref={chipsRef}
                className="ui-mpc__chips"
                aria-label="Category"
                data-more={chipsMore ? "" : undefined}
                inert={searching}
              />
            }
          >
            <UIRadio
              value="all"
              render={<Button unstyled type="button" className="ui-mpc__chip" />}
            >
              All
              <span className="ui-mpc__chip-count">{total}</span>
            </UIRadio>
            {chipGroups.map((group) => {
              const index = groups.indexOf(group);
              return (
                <UIRadio
                  value={String(index)}
                  key={group}
                  render={
                    <Button
                      unstyled
                      type="button"
                      className="ui-mpc__chip"
                      data-linked={linkedCategory === group ? "" : undefined}
                    />
                  }
                >
                  {group || "Other"}
                  <span className="ui-mpc__chip-count">
                    {list.filter((memory) => memory.category === group).length}
                  </span>
                </UIRadio>
              );
            })}
          </UIRadioGroup>

          <div className="ui-mpc__search" inert={!searching}>
            <SearchGlyph />
            <Input
              unstyled
              className="ui-mpc__input"
              placeholder="Search memories"
              aria-label="Search memories"
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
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
              className="ui-mpc__icon"
              aria-label="Close search"
              onClick={closeSearch}
            >
              <CloseGlyph />
            </Button>
          </div>

          <Button
            unstyled
            type="button"
            className="ui-mpc__icon ui-mpc__search-open"
            aria-label="Search memories"
            aria-expanded={searching}
            onClick={() => {
              setSearching(true);
              focusIn(".ui-mpc__input");
            }}
          >
            <SearchGlyph />
          </Button>
        </div>

        <div className="ui-mpc__list">
          {groups.map((group, groupIndex) => {
            const open = active === null || active === groupIndex;
            return (
              <section
                className="ui-mpc__fold"
                key={group}
                data-open={open ? "" : undefined}
                inert={!open}
                aria-label={group || "Other"}
              >
                <div className="ui-mpc__clip">
                  <h3 className="ui-mpc__group" dir="auto">
                    {group || "Other"}
                  </h3>
                  <ul className="ui-mpc__items">
                    {list
                      .filter((memory) => memory.category === group)
                      .map((memory) => {
                        const isLeaving = leaving?.id === memory.id;
                        const gone = isLeaving || forgotten?.memory.id === memory.id;
                        const rowOpen = !gone && matches(memory);
                        const isEditing = editing === memory.id;
                        return (
                          <li
                            className="ui-mpc__fold ui-mpc__fold--row"
                            key={memory.id}
                            data-open={rowOpen ? "" : undefined}
                            data-leaving={isLeaving ? "" : undefined}
                            inert={!rowOpen}
                            ref={(element) => {
                              if (element && restoredId.current === memory.id) {
                                restoredId.current = null;
                                element.scrollIntoView({ block: "nearest" });
                              }
                            }}
                          >
                            <div className="ui-mpc__clip">
                              <div
                                className="ui-mpc__item"
                                data-memory={memory.id}
                                data-paused={memory.paused ? "" : undefined}
                                data-editing={isEditing ? "" : undefined}
                                data-hot={hot === memory.id ? "" : undefined}
                                onPointerEnter={(event) => {
                                  if (event.pointerType === "mouse") setHot(memory.id);
                                }}
                                onFocus={() => setHot(memory.id)}
                                onBlur={(event) => {
                                  if (!event.currentTarget.contains(event.relatedTarget)) {
                                    setHot((current) => (current === memory.id ? null : current));
                                  }
                                }}
                              >
                                {isEditing ? (
                                  <Textarea
                                    unstyled
                                    ref={editRef}
                                    className="ui-mpc__edit"
                                    rows={1}
                                    dir="auto"
                                    aria-label="Edit memory"
                                    value={draft}
                                    onChange={(event) => setDraft(event.target.value)}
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
                                  <p className="ui-mpc__text" dir="auto">
                                    {memory.text}
                                  </p>
                                )}
                                <div className="ui-mpc__meta">
                                  {memory.source || memory.date ? (
                                    <span className="ui-mpc__source">
                                      {memory.source ? (
                                        <span
                                          className="ui-mpc__source-name"
                                          dir="auto"
                                          title={memory.source}
                                        >
                                          {memory.source}
                                        </span>
                                      ) : null}
                                      {memory.source && memory.date ? (
                                        <span className="ui-mpc__dot">{" · "}</span>
                                      ) : null}
                                      {memory.date ? (
                                        <span className="ui-mpc__date">{memory.date}</span>
                                      ) : null}
                                    </span>
                                  ) : null}
                                  {isEditing ? (
                                    <span className="ui-mpc__acts ui-mpc__acts--edit">
                                      <Button
                                        unstyled
                                        type="button"
                                        className="ui-mpc__text-btn"
                                        onClick={cancelEdit}
                                      >
                                        Cancel
                                      </Button>
                                      <Button
                                        unstyled
                                        type="button"
                                        className="ui-mpc__text-btn ui-mpc__text-btn--main"
                                        disabled={draft.trim().length === 0}
                                        onClick={saveEdit}
                                      >
                                        Save
                                      </Button>
                                    </span>
                                  ) : (
                                    <>
                                      <span
                                        className="ui-mpc__tag"
                                        aria-hidden={!memory.paused}
                                        data-on={memory.paused ? "" : undefined}
                                      >
                                        Paused
                                      </span>
                                      <span className="ui-mpc__acts">
                                        <Button
                                          unstyled
                                          type="button"
                                          className="ui-mpc__icon"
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
                                          className="ui-mpc__icon"
                                          data-act="pause"
                                          aria-label={`${memory.paused ? "Resume" : "Pause"} “${memory.text}”`}
                                          title={memory.paused ? "Resume" : "Pause"}
                                          onClick={() => pause(memory)}
                                        >
                                          <span className="ui-mpc__icon-swap">
                                            {memory.paused ? <PlayGlyph /> : <PauseGlyph />}
                                          </span>
                                        </Button>
                                        <Button
                                          unstyled
                                          type="button"
                                          className="ui-mpc__icon ui-mpc__icon--forget"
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
                      })}
                  </ul>
                </div>
              </section>
            );
          })}
          <div
            className="ui-mpc__fold"
            data-open={visibleCount === 0 ? "" : undefined}
            inert={visibleCount !== 0}
          >
            <div className="ui-mpc__clip">
              <p className="ui-mpc__empty" dir="auto">
                {total === 0
                  ? "Nothing remembered yet"
                  : needle !== ""
                    ? `No memory mentions “${query.trim()}”`
                    : "No memories here"}
              </p>
            </div>
          </div>
        </div>

        <div className="ui-mpc__bottom">
          <div className="ui-mpc__fold" data-open={adding ? undefined : ""} inert={adding}>
            <div className="ui-mpc__clip">
              <Button
                unstyled
                type="button"
                className="ui-mpc__add"
                aria-expanded={adding}
                aria-controls={`${id}-new`}
                onClick={() => {
                  setAdding(true);
                  setEditing(null);
                  setNewText("");
                  setNewHeight(20);
                  setAddCategory(groups[active ?? 0] ?? catOptions[0] ?? "General");
                }}
              >
                <PlusGlyph />
                New memory
              </Button>
            </div>
          </div>
          <div
            id={`${id}-new`}
            className="ui-mpc__fold"
            data-open={adding ? "" : undefined}
            inert={!adding}
          >
            <div className="ui-mpc__clip">
              <div className="ui-mpc__new">
                <Textarea
                  unstyled
                  ref={newRef}
                  className="ui-mpc__edit ui-mpc__edit--new"
                  rows={1}
                  placeholder="Something the assistant should remember…"
                  dir="auto"
                  aria-label="New memory"
                  style={{ height: `${newHeight}px` }}
                  value={newText}
                  onChange={(event) => {
                    setNewText(event.target.value);
                    setNewHeight(Math.max(20, event.target.scrollHeight));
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
                <div className="ui-mpc__new-row">
                  <UIRadioGroup
                    value={String(Math.max(0, catOptions.indexOf(addCategory)))}
                    onValueChange={(next) => {
                      setAddCategory(catOptions[Number(next)] ?? "");
                    }}
                    render={
                      <div
                        ref={catsRef}
                        className="ui-mpc__cats"
                        aria-label="Category of the new memory"
                        data-more={catsMore ? "" : undefined}
                      />
                    }
                  >
                    {catOptions.map((group, index) => (
                      <UIRadio
                        value={String(index)}
                        key={group}
                        render={
                          <Button
                            unstyled
                            type="button"
                            className="ui-mpc__cat"
                            title={group || "Other"}
                          />
                        }
                      >
                        <span className="ui-mpc__cat-label" dir="auto">
                          {group || "Other"}
                        </span>
                      </UIRadio>
                    ))}
                  </UIRadioGroup>
                  <span className="ui-mpc__acts ui-mpc__acts--edit">
                    <Button unstyled type="button" className="ui-mpc__text-btn" onClick={cancelNew}>
                      Cancel
                    </Button>
                    <Button
                      unstyled
                      type="button"
                      className="ui-mpc__text-btn ui-mpc__text-btn--main"
                      disabled={newText.trim().length === 0}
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

        <div className="ui-mpc__foot">
          <span className="ui-mpc__caption" aria-live="polite">
            <span className="ui-mpc__swap">
              {outNode ? (
                <span className="ui-mpc__swap-item" data-out="">
                  {outNode}
                </span>
              ) : null}
              <span className="ui-mpc__swap-item" key={captionKey}>
                {caption}
              </span>
            </span>
          </span>
          {forgotten ? (
            <Button
              unstyled
              type="button"
              className="ui-mpc__action ui-mpc__action--undo"
              onClick={restore}
            >
              <UndoGlyph />
              Undo
            </Button>
          ) : action ? (
            <Button unstyled type="button" className="ui-mpc__action" onClick={action.onClick}>
              <span className="ui-mpc__action-label">{action.label}</span>
              <ArrowGlyph />
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function Glyph({ children, solid = false }: { children: ReactNode; solid?: boolean }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className="ui-mpc__glyph"
      data-solid={solid ? "" : undefined}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

function InfoGlyph({ solid }: { solid?: boolean }) {
  return (
    <Glyph solid={solid}>
      <path
        d="M8 1.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13Zm0 5.4a.6.6 0 0 0-.6.6v3.6a.6.6 0 0 0 1.2 0V7.5a.6.6 0 0 0-.6-.6Zm0-2.3a.8.8 0 1 0 0 1.6.8.8 0 0 0 0-1.6Z"
        fillRule="evenodd"
      />
    </Glyph>
  );
}

function SearchGlyph() {
  return (
    <Glyph>
      <path
        d="M7.2 11.9a4.7 4.7 0 1 0 0-9.4 4.7 4.7 0 0 0 0 9.4ZM10.6 10.6l2.9 2.9"
        fillRule="evenodd"
      />
    </Glyph>
  );
}

function CloseGlyph() {
  return (
    <Glyph>
      <path d="m4.5 4.5 7 7m0-7-7 7" fillRule="evenodd" />
    </Glyph>
  );
}

function EditGlyph() {
  return (
    <Glyph>
      <path
        d="M9.8 3.7l2.5 2.5M3 13l.6-3 6.9-6.9a1.4 1.4 0 0 1 2 0l.4.4a1.4 1.4 0 0 1 0 2L6 12.4 3 13Z"
        fillRule="evenodd"
      />
    </Glyph>
  );
}

function PauseGlyph() {
  return (
    <Glyph solid>
      <path
        d="M4.5 3.5a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9Zm4 0a1 1 0 0 1 1-1h1a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-1a1 1 0 0 1-1-1v-9Z"
        fillRule="evenodd"
      />
    </Glyph>
  );
}

function PlayGlyph() {
  return (
    <Glyph solid>
      <path
        d="M4.8 2.9a.8.8 0 0 1 1.2-.7l7 5.1a.8.8 0 0 1 0 1.4l-7 5.1a.8.8 0 0 1-1.2-.7V2.9Z"
        fillRule="evenodd"
      />
    </Glyph>
  );
}

function TrashGlyph() {
  return (
    <Glyph>
      <path
        d="M2.5 4.5h11M6.5 4.5V3.2a.7.7 0 0 1 .7-.7h1.6a.7.7 0 0 1 .7.7v1.3M4 4.5l.6 8a1.1 1.1 0 0 0 1.1 1h4.6a1.1 1.1 0 0 0 1.1-1l.6-8M6.8 7.2v3.6M9.2 7.2v3.6"
        fillRule="evenodd"
      />
    </Glyph>
  );
}

function PlusGlyph() {
  return (
    <Glyph>
      <path d="M8 3.5v9M3.5 8h9" fillRule="evenodd" />
    </Glyph>
  );
}

function UndoGlyph() {
  return (
    <Glyph>
      <path d="M6.3 3.4 3.1 6.6l3.2 3.2M3.4 6.6h4.9a4.1 4.1 0 0 1 0 8.2H5.6" fillRule="evenodd" />
    </Glyph>
  );
}

function ArrowGlyph() {
  return (
    <Glyph>
      <path d="M3.5 8h9M9 4.5 12.5 8 9 11.5" fillRule="evenodd" />
    </Glyph>
  );
}
