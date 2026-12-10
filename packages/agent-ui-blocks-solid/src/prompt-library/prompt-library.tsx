/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  For,
  Show,
  children as resolveChildren,
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  onSettled,
  untrack,
} from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/prompt-library/prompt-library.css";
import { Button } from "@danzatsu/agent-ui-solid/button";
import { Input } from "@danzatsu/agent-ui-solid/input";

export interface PromptVariable {
  /** Shown in the caption and the input's accessible name */
  description?: string;
  /** Pre-fills the token */
  default?: string;
}

export interface PromptTemplate {
  id: string;
  title: string;
  category?: string;
  /** Prompt body with {variable} tokens */
  body: string;
  variables?: Record<string, PromptVariable>;
}

export interface PromptLibraryProps {
  templates: PromptTemplate[];
  value?: string;
  defaultValue?: string;
  onSelect?: (id: string) => void;
  /** Sends the composed prompt; only enabled once every variable is filled */
  onUse?: (prompt: string, template: PromptTemplate, values: Record<string, string>) => void;
  onCopy?: (prompt: string) => void;
  title?: string;
  useLabel?: string;
  className?: string;
}

const TONES = ["blue", "violet", "amber", "green", "red", "gray"];
const VARS_RE = /\{([A-Za-z0-9_-]+)\}/g;

interface Part {
  text?: string;
  name?: string;
  tail?: string;
}

function partsOf(body: string): Part[] {
  const parts: Part[] = [];
  let at = 0;
  for (const match of body.matchAll(VARS_RE)) {
    if (match.index! > at) parts.push({ text: body.slice(at, match.index) });
    const end = match.index! + match[0].length;
    const tail = /^[.,;:!?)\]"'’…]+/.exec(body.slice(end))?.[0] ?? "";
    parts.push({ name: match[1], tail });
    at = end + tail.length;
  }
  if (at < body.length) parts.push({ text: body.slice(at) });
  return parts;
}

const varsOf = (body: string): string[] => [
  ...new Set([...body.matchAll(VARS_RE)].map((match) => match[1]!)),
];

const compose = (body: string, values: Record<string, string>): string =>
  body.replace(VARS_RE, (whole, name) => (values[name]?.trim() ? values[name] : whole));

const numberFormat = new Intl.NumberFormat("en");

const wordsOf = (text: string): number => Math.max(1, Math.round(text.length / 4));

function defaultValues(template: PromptTemplate): Record<string, string> {
  const values: Record<string, string> = {};
  for (const name of varsOf(template.body)) {
    values[name] = template.variables?.[name]?.default ?? "";
  }
  return values;
}

const easeOutQuart = (t: number): number => 1 - (1 - t) ** 4;

function reducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/** Tweens one number whenever its target changes. */
function useTween(target: () => number, duration: number): () => number {
  const [value, setValue] = createSignal(untrack(target));
  let current = untrack(target);
  createEffect(
    () => target(),
    (next) => {
      const from = current;
      if (reducedMotion() || from === next) {
        current = next;
        setValue(() => next);
        return undefined;
      }
      const start = performance.now();
      let frame = 0;
      const tick = (now: number): void => {
        const t = Math.min(1, (now - start) / duration);
        current = from + (next - from) * easeOutQuart(t);
        setValue(() => current);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    },
  );
  return value;
}

interface SwapProps {
  id: string;
  tone?: string;
  children: JSX.Element;
}

interface SwapSnapshot {
  id: string;
  tone?: string;
  node: JSX.Element;
}

/** The caption crossfades between its states, the outgoing line fading over the new one. */
function Swap(props: SwapProps): JSX.Element {
  const kids = resolveChildren(() => props.children);
  const [current, setCurrent] = createSignal(untrack(() => props.id));
  const [out, setOut] = createSignal<SwapSnapshot | null>(null);
  let last: SwapSnapshot = {
    id: untrack(() => props.id),
    tone: untrack(() => props.tone),
    node: untrack(kids),
  };
  createEffect(
    () => [props.id, props.tone, kids()] as const,
    ([id, tone, node]) => {
      if (last.id !== id) {
        if (!reducedMotion()) setOut(() => last);
        setCurrent(() => id);
      }
      last = { id, tone, node };
    },
  );
  createEffect(
    () => out(),
    (snapshot) => {
      if (snapshot === null) return undefined;
      const timer = window.setTimeout(() => setOut(() => null), 260);
      return () => window.clearTimeout(timer);
    },
  );
  return (
    <span class="ui-plic__swap">
      <Show when={out()} keyed>
        {(snapshot) => (
          <span class="ui-plic__swap-item" data-out="" data-tone={snapshot.tone} aria-hidden="true">
            {snapshot.node}
          </span>
        )}
      </Show>
      <Show when={current()} keyed>
        {(_id) => (
          <span class="ui-plic__swap-item" data-tone={props.tone}>
            {kids()}
          </span>
        )}
      </Show>
    </span>
  );
}

const STROKE = {
  stroke: "currentColor",
  "stroke-width": 1.1,
  "stroke-linecap": "round",
  "stroke-linejoin": "round",
} as const;

const SearchIcon = (): JSX.Element => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="7.25" cy="7.25" r="4.25" {...STROKE} />
    <path d="m10.5 10.5 3 3" {...STROKE} />
  </svg>
);

const CopyIcon = (): JSX.Element => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.75" {...STROKE} />
    <path
      d="M10.5 5.5V4.25A1.75 1.75 0 0 0 8.75 2.5h-4.5A1.75 1.75 0 0 0 2.5 4.25v4.5c0 .97.78 1.75 1.75 1.75H5.5"
      {...STROKE}
    />
  </svg>
);

const DoneIcon = (): JSX.Element => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m3.5 8.25 3 3 6-6.5" {...STROKE} stroke-width={1.4} />
  </svg>
);

const ArrowIcon = (): JSX.Element => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3.5 8h9M9 4.5 12.5 8 9 11.5" {...STROKE} stroke-width={1.25} />
  </svg>
);

interface PanelProps {
  template: PromptTemplate;
  tone: string;
  values: Record<string, string>;
  flash: { name: string; n: number } | null;
  idBase: string;
  onChange?: (name: string, value: string) => void;
  onHint?: (name: string | null) => void;
  onEnter?: (name: string) => void;
  out?: boolean;
}

function Panel(props: PanelProps): JSX.Element {
  const pieces = createMemo(() => partsOf(props.template.body));
  const names = createMemo(() => varsOf(props.template.body));
  const filled = createMemo(() => names().filter((name) => props.values[name]?.trim()).length);
  const flashOf = (name: string): string | undefined =>
    props.flash && props.flash.name === name ? (props.flash.n % 2 ? "a" : "b") : undefined;
  return (
    <div
      class="ui-plic__panel"
      data-out={props.out ? "" : undefined}
      aria-hidden={props.out ? "true" : undefined}
      inert={props.out}
    >
      <div class="ui-plic__panel-head">
        <span class="ui-plic__panel-title" dir="auto" title={props.template.title}>
          {props.template.title}
        </span>
        {props.template.category ? (
          <span
            class="ui-plic__tag"
            data-tone={props.tone}
            dir="auto"
            title={props.template.category}
          >
            {props.template.category}
          </span>
        ) : null}
        {names().length > 0 ? (
          <span class="ui-plic__count">
            {names().length <= 12 ? (
              <span class="ui-plic__bars" aria-hidden="true">
                <For each={names()}>
                  {(name) => (
                    <span
                      class="ui-plic__bar"
                      data-on={props.values[name]?.trim() ? "" : undefined}
                    />
                  )}
                </For>
              </span>
            ) : null}
            {filled()} of {names().length} filled
          </span>
        ) : null}
      </div>
      <p class="ui-plic__body" dir="auto">
        <For each={pieces()}>
          {(piece) =>
            piece.text !== undefined ? (
              piece.text
            ) : (
              <span class="ui-plic__glue">
                <span
                  class="ui-plic__token"
                  data-filled={props.values[piece.name!]?.trim() ? "" : undefined}
                  data-flash={flashOf(piece.name!)}
                  onPointerEnter={(event) => {
                    if (event.pointerType === "mouse") props.onHint?.(piece.name!);
                  }}
                  onPointerLeave={(event) => {
                    if (event.pointerType === "mouse") props.onHint?.(null);
                  }}
                >
                  <span class="ui-plic__sizer" aria-hidden="true">
                    {props.values[piece.name!] || piece.name}
                  </span>
                  <Input
                    unstyled
                    class="ui-plic__input"
                    data-var={piece.name}
                    size={1}
                    value={props.values[piece.name!] ?? ""}
                    placeholder={piece.name}
                    aria-label={
                      props.template.variables?.[piece.name!]?.description
                        ? `${piece.name} – ${props.template.variables[piece.name!]!.description}`
                        : piece.name!
                    }
                    spellcheck="false"
                    autocomplete="off"
                    onInput={(event) => props.onChange?.(piece.name!, event.currentTarget.value)}
                    onFocusIn={() => props.onHint?.(piece.name!)}
                    onFocusOut={() => props.onHint?.(null)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        props.onEnter?.(piece.name!);
                      }
                    }}
                  />
                </span>
                {piece.tail}
              </span>
            )
          }
        </For>
      </p>
      <div class="ui-plic__label" id={`${props.idBase}-preview`}>
        Preview
      </div>
      <div
        class="ui-plic__preview"
        dir="auto"
        aria-labelledby={`${props.idBase}-preview`}
        role="region"
      >
        <For each={pieces()}>
          {(piece) =>
            piece.text !== undefined ? (
              piece.text
            ) : (
              <span class="ui-plic__glue">
                {props.values[piece.name!]?.trim() ? (
                  <span class="ui-plic__fill" data-flash={flashOf(piece.name!)}>
                    {props.values[piece.name!]}
                  </span>
                ) : (
                  <span class="ui-plic__hole">{`{${piece.name}}`}</span>
                )}
                {piece.tail}
              </span>
            )
          }
        </For>
      </div>
    </div>
  );
}

interface OptionProps {
  id: string;
  title: string;
  category?: string;
  tone: string;
  on: boolean;
  focusable: boolean;
  pick: (id: string) => void;
  register: (id: string, element: HTMLDivElement | null) => void;
}

function Option(props: OptionProps): JSX.Element {
  onSettled(() => () => props.register(props.id, null));
  return (
    <div
      ref={(element) => props.register(props.id, element)}
      class="ui-plic__option"
      role="option"
      aria-selected={props.on ? "true" : "false"}
      tabindex={props.focusable ? 0 : -1}
      onClick={() => props.pick(props.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          props.pick(props.id);
        }
      }}
    >
      <span class="ui-plic__option-title" dir="auto" title={props.title}>
        {props.title}
      </span>
      {props.category ? (
        <span class="ui-plic__tag" data-tone={props.tone} dir="auto" title={props.category}>
          {props.category}
        </span>
      ) : null}
    </div>
  );
}

export function PromptLibrary(props: PromptLibraryProps): JSX.Element {
  const id = createUniqueId();
  const [innerValue, setInnerValue] = createSignal<string | undefined>(
    untrack(() => props.defaultValue ?? props.templates[0]?.id),
  );
  const currentId = (): string | undefined => props.value ?? innerValue();
  const selected = createMemo(
    () => props.templates.find((entry) => entry.id === currentId()) ?? props.templates[0],
  );
  const [search, setSearch] = createSignal("");
  const [overrides, setOverrides] = createSignal<Record<string, Record<string, string>>>({});
  const valuesFor = (template: PromptTemplate): Record<string, string> => ({
    ...defaultValues(template),
    ...overrides()[template.id],
  });
  const [flash, setFlash] = createSignal<{ name: string; n: number } | null>(null);
  const [hint, setHint] = createSignal<string | null>(null);
  const [hoverUse, setHoverUse] = createSignal(false);
  const [toast, setToast] = createSignal<{ id: number; kind: "copied" | "used" } | null>(null);
  const [announce, setAnnounce] = createSignal("");
  const toneFor = createMemo(() => {
    const tones = new Map<string, string>();
    for (const entry of props.templates) {
      if (entry.category && !tones.has(entry.category)) {
        tones.set(entry.category, TONES[tones.size % TONES.length]!);
      }
    }
    return (template: PromptTemplate): string =>
      (template as PromptTemplate & { tone?: string }).tone ??
      tones.get(template.category ?? "") ??
      "gray";
  });

  const needle = (): string => search().trim().toLowerCase();
  const filtered = createMemo(() => {
    const needleValue = needle();
    return needleValue
      ? props.templates.filter((entry) =>
          [entry.title, entry.category ?? "", entry.body].some((text) =>
            text.toLowerCase().includes(needleValue),
          ),
        )
      : props.templates;
  });

  const select = (next: string): void => {
    if (next !== currentId()) {
      if (props.value === undefined) setInnerValue(() => next);
      props.onSelect?.(next);
    }
  };

  const [outSwap, setOutSwap] = createSignal<{ id: string; key: number } | null>(null);
  const [lastId, setLastId] = createSignal<string | undefined>(untrack(() => selected()?.id));
  createEffect(
    () => [selected()?.id, lastId()] as const,
    ([selectedId, previous]) => {
      if (selectedId === undefined || selectedId === previous) return;
      if (previous !== undefined && !reducedMotion()) {
        setOutSwap(() => ({ id: previous, key: Date.now() }));
      }
      setLastId(() => selectedId);
      setHint(() => null);
      setFlash(() => null);
    },
  );
  createEffect(
    () => outSwap(),
    (swap) => {
      if (swap === null) return undefined;
      const timer = window.setTimeout(() => setOutSwap(() => null), 260);
      return () => window.clearTimeout(timer);
    },
  );
  const outTemplate = createMemo(() => {
    const swap = outSwap();
    return swap ? props.templates.find((entry) => entry.id === swap.id) : undefined;
  });
  const outPair = createMemo(() => {
    const swap = outSwap();
    const template = outTemplate();
    return swap && template ? { template, key: swap.key } : null;
  });

  let listRef: HTMLDivElement | undefined;
  const optionRefs = new Map<string, HTMLDivElement>();
  const register = (entryId: string, element: HTMLDivElement | null): void => {
    if (element) optionRefs.set(entryId, element);
    else optionRefs.delete(entryId);
  };

  const [glide, setGlide] = createSignal({ y: 0, h: 0, on: false, moved: false });
  const optionIds = createMemo(() =>
    filtered()
      .map((entry) => entry.id)
      .join("|"),
  );
  const selectedVisible = (): boolean => filtered().some((entry) => entry.id === selected()?.id);
  createEffect(
    () => [selected()?.id, optionIds()] as const,
    ([selectedId]) => {
      const measure = (): void => {
        const element = selectedId === undefined ? undefined : optionRefs.get(selectedId);
        setGlide((current) =>
          element
            ? { y: element.offsetTop, h: element.offsetHeight, on: true, moved: current.on }
            : { ...current, on: false, moved: false },
        );
      };
      measure();
      const list = listRef;
      if (!list || typeof ResizeObserver === "undefined") return undefined;
      const observer = new ResizeObserver(measure);
      observer.observe(list);
      return () => observer.disconnect();
    },
  );

  const listKey = (event: KeyboardEvent & { currentTarget: HTMLDivElement }): void => {
    const entries = filtered();
    if (!entries.length) return;
    const at = entries.findIndex((entry) => entry.id === selected()?.id);
    let next = -1;
    if (event.key === "ArrowDown") next = at < 0 ? 0 : Math.min(entries.length - 1, at + 1);
    else if (event.key === "ArrowUp") next = at < 0 ? entries.length - 1 : Math.max(0, at - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = entries.length - 1;
    else return;
    event.preventDefault();
    select(entries[next]!.id);
    optionRefs.get(entries[next]!.id)?.focus();
  };

  const searchKey = (event: KeyboardEvent & { currentTarget: HTMLInputElement }): void => {
    const entries = filtered();
    if (event.key === "ArrowDown" && entries.length) {
      event.preventDefault();
      const entry = entries.find((item) => item.id === selected()?.id) ?? entries[0]!;
      select(entry.id);
      optionRefs.get(entry.id)?.focus();
    } else if (event.key === "Escape" && search()) {
      event.preventDefault();
      setSearch(() => "");
    }
  };

  const values = (): Record<string, string> => {
    const template = selected();
    return template ? valuesFor(template) : {};
  };
  const missing = createMemo(() => {
    const template = selected();
    return template ? varsOf(template.body).filter((name) => !values()[name]?.trim()) : [];
  });
  const ready = createMemo(() => !!selected() && missing().length === 0);
  const composed = createMemo(() => {
    const template = selected();
    return template ? compose(template.body, values()) : "";
  });
  const tokens = useTween(() => wordsOf(composed()), 420);

  const setVar = (name: string, next: string): void => {
    const template = selected();
    if (!template) return;
    const templateId = template.id;
    setOverrides((current) => ({
      ...current,
      [templateId]: { ...defaultValues(template), ...current[templateId], [name]: next },
    }));
    setFlash((current) => ({ name, n: (current?.n ?? 0) + 1 }));
  };

  const [pulse, setPulse] = createSignal(0);
  let wasReady = untrack(ready);
  let lastTemplate = untrack(() => selected()?.id);
  createEffect(
    () => [ready(), selected()?.id] as const,
    ([isReady, templateId]) => {
      if (isReady && !wasReady && lastTemplate === templateId) {
        setPulse((count) => count + 1);
        setAnnounce(() => "All variables filled");
      }
      wasReady = isReady;
      lastTemplate = templateId;
    },
  );

  let rootRef: HTMLDivElement | undefined;
  const send = (): void => {
    const template = selected();
    if (!ready() || !template) return;
    props.onUse?.(composed(), template, values());
    setToast({ id: Date.now(), kind: "used" });
    setAnnounce(() => `${template.title} used`);
  };
  const nextVar = (name: string): void => {
    const inputs = [
      ...(rootRef?.querySelectorAll<HTMLInputElement>(
        ".ui-plic__panel:not([data-out]) .ui-plic__input",
      ) ?? []),
    ];
    const at = inputs.findIndex((input) => input.dataset.var === name);
    const next = [...inputs.slice(at + 1), ...inputs.slice(0, at)].find(
      (input) => !input.value.trim(),
    );
    if (next) next.focus();
    else send();
  };
  const copyPrompt = async (): Promise<void> => {
    try {
      await navigator.clipboard?.writeText(composed());
    } catch {
      // clipboard unavailable
    }
    props.onCopy?.(composed());
    setToast({ id: Date.now(), kind: "copied" });
    setAnnounce(() => "Prompt copied");
  };

  createEffect(
    () => toast(),
    (current) => {
      if (current === null) return undefined;
      const timer = window.setTimeout(() => setToast(() => null), 1800);
      return () => window.clearTimeout(timer);
    },
  );
  createEffect(
    () => announce(),
    (current) => {
      if (!current) return undefined;
      const timer = window.setTimeout(() => setAnnounce(() => ""), 2000);
      return () => window.clearTimeout(timer);
    },
  );

  const estimate = (): number => Math.round(tokens());
  const hinted = (): string | null => {
    const name = hint();
    const template = selected();
    return name && template && varsOf(template.body).includes(name) ? name : null;
  };

  const caption = createMemo<JSX.Element>(() => {
    const template = selected();
    const copy = toast();
    const name = hinted();
    if (copy) return copy.kind === "copied" ? "Copied to clipboard" : "Prompt sent";
    if (name) {
      const description = template?.variables?.[name]?.description;
      return (
        <>
          <b>{name}</b> · {description ?? (values()[name]?.trim() ? "filled" : "fill this in")}
        </>
      );
    }
    if (hoverUse() && !ready()) return `Fill ${missing().length} more to use`;
    return template ? (
      <>
        ~{numberFormat.format(estimate())} {estimate() === 1 ? "token" : "tokens"}
      </>
    ) : null;
  });
  const captionKey = createMemo((): string => {
    const copy = toast();
    if (copy) return `${copy.kind}-${copy.id}`;
    const name = hinted();
    if (name) return `hint-${name}`;
    if (hoverUse() && !ready()) return "missing";
    return "tokens";
  });
  const captionTone = createMemo((): string | undefined => (toast() ? "ok" : undefined));

  return (
    <div
      ref={(element) => {
        rootRef = element;
      }}
      class={cn("ui-plic", props.className)}
      role="group"
      aria-labelledby={`${id}-title`}
    >
      <div class="ui-plic__card">
        <div class="ui-plic__cols">
          <div class="ui-plic__side">
            <div class="ui-plic__side-head">
              <span id={`${id}-title`} class="ui-plic__title" title={props.title ?? "Prompts"}>
                {props.title ?? "Prompts"}
              </span>
              <span class="ui-plic__total">{numberFormat.format(props.templates.length)}</span>
            </div>
            <label class="ui-plic__search" for={`${id}-search`}>
              <SearchIcon />
              <Input
                unstyled
                id={`${id}-search`}
                type="search"
                value={search()}
                placeholder="Search templates"
                aria-label="Search templates"
                aria-controls={`${id}-list`}
                onInput={(event) => setSearch(() => event.currentTarget.value)}
                onKeyDown={searchKey}
              />
            </label>
            <div
              ref={(element) => {
                listRef = element;
              }}
              id={`${id}-list`}
              class="ui-plic__list"
              data-scroll={filtered().length > 12 ? "" : undefined}
              role="listbox"
              aria-label="Templates"
              tabindex={0}
              onKeyDown={listKey}
            >
              <span
                class="ui-plic__glide"
                aria-hidden="true"
                data-on={glide().on ? "" : undefined}
                data-moved={glide().moved ? "" : undefined}
                style={{ transform: `translateY(${glide().y}px)`, height: `${glide().h}px` }}
              />
              <For each={filtered()} keyed={(entry) => entry.id}>
                {(entry) => (
                  <Option
                    id={entry().id}
                    title={entry().title}
                    category={entry().category}
                    tone={toneFor()(entry())}
                    on={entry().id === selected()?.id}
                    focusable={
                      entry().id === selected()?.id ||
                      (!selectedVisible() && entry() === filtered()[0])
                    }
                    pick={select}
                    register={register}
                  />
                )}
              </For>
              <Show when={filtered().length === 0}>
                <div class="ui-plic__empty">
                  {props.templates.length ? "No templates match" : "No templates yet"}
                </div>
              </Show>
            </div>
          </div>
          <div class="ui-plic__main">
            <Show when={outPair()} keyed>
              {(pair) => (
                <Panel
                  template={pair.template}
                  tone={toneFor()(pair.template)}
                  values={valuesFor(pair.template)}
                  flash={null}
                  idBase={`${id}-out`}
                  out
                />
              )}
            </Show>
            <Show when={selected()} keyed>
              {(template) => (
                <Panel
                  template={template}
                  tone={toneFor()(template)}
                  values={valuesFor(template)}
                  flash={flash()}
                  idBase={id}
                  onChange={setVar}
                  onHint={setHint}
                  onEnter={nextVar}
                />
              )}
            </Show>
          </div>
        </div>
        <div class="ui-plic__foot">
          <span class="ui-plic__caption">
            <Swap id={captionKey()} tone={captionTone()}>
              {caption()}
            </Swap>
          </span>
          <Button
            unstyled
            type="button"
            class="ui-plic__copy"
            onClick={() => void copyPrompt()}
            aria-label="Copy prompt"
            disabled={!selected()}
          >
            <span
              class="ui-plic__copy-icon"
              data-done={toast()?.kind === "copied" ? "" : undefined}
            >
              <Show when={toast()?.kind === "copied"} fallback={<CopyIcon />}>
                <DoneIcon />
              </Show>
            </span>
            <span class="ui-plic__copy-text">Copy</span>
          </Button>
          <Button
            unstyled
            type="button"
            class="ui-plic__use"
            aria-disabled={ready() ? "false" : "true"}
            data-pulse={pulse() ? (pulse() % 2 ? "a" : "b") : undefined}
            onClick={send}
            onPointerEnter={() => setHoverUse(true)}
            onPointerLeave={() => setHoverUse(false)}
            onFocusIn={() => setHoverUse(true)}
            onFocusOut={() => setHoverUse(false)}
            title={props.useLabel ?? "Use prompt"}
          >
            <span class="ui-plic__use-label">{props.useLabel ?? "Use prompt"}</span>
            <ArrowIcon />
          </Button>
        </div>
      </div>
      <span class="ui-plic__sr" role="status" aria-live="polite">
        {announce()}
      </span>
    </div>
  );
}
