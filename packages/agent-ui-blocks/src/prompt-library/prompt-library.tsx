"use client";

/* oxlint-disable react/refs react/purity react/exhaustive-effect-dependencies react-hooks/exhaustive-deps react/set-state-in-effect react/immutability react/no-object-type-as-default-prop react/no-array-index-key oxc/no-map-spread jsx-a11y/click-events-have-key-events jsx-a11y/interactive-supports-focus jsx-a11y/control-has-associated-label unicorn/prefer-add-event-listener unicorn/no-useless-spread unicorn/no-array-sort eslint/no-extra-boolean-cast eslint/no-unused-expressions typescript/no-unnecessary-type-assertion typescript/no-unnecessary-type-conversion typescript/no-unsafe-type-assertion */

import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/prompt-library/prompt-library.css";
import { Button } from "@danzatsu/agent-ui/button";
import { Input } from "@danzatsu/agent-ui/input";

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
function useTween(target: number, duration: number): number {
  const [value, setValue] = useState(target);
  const current = useRef(target);
  useEffect(() => {
    const from = current.current;
    if (reducedMotion() || from === target) {
      current.current = target;
      setValue(target);
      return undefined;
    }
    const start = performance.now();
    let frame = 0;
    const tick = (now: number): void => {
      const t = Math.min(1, (now - start) / duration);
      current.current = from + (target - from) * easeOutQuart(t);
      setValue(current.current);
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

interface SwapProps {
  id: string;
  tone?: string;
  children: ReactNode;
}

function Swap({ id, tone, children }: SwapProps): ReactNode {
  const last = useRef({ id, tone, node: children });
  const [current, setCurrent] = useState(id);
  const [out, setOut] = useState<{ id: string; tone?: string; node: ReactNode } | null>(null);
  if (current !== id) {
    setCurrent(id);
    if (!reducedMotion()) setOut(last.current);
  }
  // react-doctor-disable-next-line no-ref-current-in-render -- render-phase snapshot for the caption crossfade.
  last.current = { id, tone, node: children };
  useEffect(() => {
    if (!out) return undefined;
    const timer = window.setTimeout(() => setOut(null), 260);
    return () => window.clearTimeout(timer);
  }, [out]);
  return (
    <span className="ui-plic__swap">
      {out ? (
        <span
          className="ui-plic__swap-item"
          data-out=""
          data-tone={out.tone}
          aria-hidden="true"
          key={`out-${out.id}`}
        >
          {out.node}
        </span>
      ) : null}
      <span className="ui-plic__swap-item" data-tone={tone} key={id}>
        {children}
      </span>
    </span>
  );
}

const STROKE = {
  stroke: "currentColor",
  strokeWidth: 1.1,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const SearchIcon = (): ReactNode => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <circle cx="7.25" cy="7.25" r="4.25" {...STROKE} />
    <path d="m10.5 10.5 3 3" {...STROKE} />
  </svg>
);

const CopyIcon = (): ReactNode => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.75" {...STROKE} />
    <path
      d="M10.5 5.5V4.25A1.75 1.75 0 0 0 8.75 2.5h-4.5A1.75 1.75 0 0 0 2.5 4.25v4.5c0 .97.78 1.75 1.75 1.75H5.5"
      {...STROKE}
    />
  </svg>
);

const DoneIcon = (): ReactNode => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="m3.5 8.25 3 3 6-6.5" {...STROKE} strokeWidth={1.4} />
  </svg>
);

const ArrowIcon = (): ReactNode => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M3.5 8h9M9 4.5 12.5 8 9 11.5" {...STROKE} strokeWidth={1.25} />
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

function Panel({
  template,
  tone,
  values,
  flash,
  idBase,
  onChange,
  onHint,
  onEnter,
  out,
}: PanelProps): ReactNode {
  const pieces = partsOf(template.body);
  const names = varsOf(template.body);
  const filled = names.filter((name) => values[name]?.trim()).length;
  const flashOf = (name: string): string | undefined =>
    flash && flash.name === name ? (flash.n % 2 ? "a" : "b") : undefined;
  return (
    <div
      className="ui-plic__panel"
      data-out={out ? "" : undefined}
      aria-hidden={out || undefined}
      inert={out}
    >
      <div className="ui-plic__panel-head">
        <span className="ui-plic__panel-title" dir="auto" title={template.title}>
          {template.title}
        </span>
        {template.category ? (
          <span className="ui-plic__tag" data-tone={tone} dir="auto" title={template.category}>
            {template.category}
          </span>
        ) : null}
        {names.length > 0 ? (
          <span className="ui-plic__count">
            {names.length <= 12 ? (
              <span className="ui-plic__bars" aria-hidden="true">
                {names.map((name) => (
                  <span
                    className="ui-plic__bar"
                    data-on={values[name]?.trim() ? "" : undefined}
                    key={name}
                  />
                ))}
              </span>
            ) : null}
            {filled} of {names.length} filled
          </span>
        ) : null}
      </div>
      <p className="ui-plic__body" dir="auto">
        {pieces.map((piece, at) =>
          "text" in piece ? (
            <Fragment key={at}>{piece.text}</Fragment>
          ) : (
            <span className="ui-plic__glue" key={at}>
              <span
                className="ui-plic__token"
                data-filled={values[piece.name!]?.trim() ? "" : undefined}
                data-flash={flashOf(piece.name!)}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") onHint?.(piece.name!);
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === "mouse") onHint?.(null);
                }}
              >
                <span className="ui-plic__sizer" aria-hidden="true">
                  {values[piece.name!] || piece.name}
                </span>
                <Input
                  unstyled
                  className="ui-plic__input"
                  data-var={piece.name}
                  size={1}
                  value={values[piece.name!] ?? ""}
                  placeholder={piece.name}
                  aria-label={
                    template.variables?.[piece.name!]?.description
                      ? `${piece.name} – ${template.variables[piece.name!]!.description}`
                      : piece.name!
                  }
                  spellCheck={false}
                  autoComplete="off"
                  onChange={(event) => onChange?.(piece.name!, event.target.value)}
                  onFocus={() => onHint?.(piece.name!)}
                  onBlur={() => onHint?.(null)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      onEnter?.(piece.name!);
                    }
                  }}
                />
              </span>
              {piece.tail}
            </span>
          ),
        )}
      </p>
      <div className="ui-plic__label" id={`${idBase}-preview`}>
        Preview
      </div>
      <div
        className="ui-plic__preview"
        dir="auto"
        aria-labelledby={`${idBase}-preview`}
        role="region"
      >
        {pieces.map((piece, at) =>
          "text" in piece ? (
            <Fragment key={at}>{piece.text}</Fragment>
          ) : (
            <span className="ui-plic__glue" key={at}>
              {values[piece.name!]?.trim() ? (
                <span className="ui-plic__fill" data-flash={flashOf(piece.name!)}>
                  {values[piece.name!]}
                </span>
              ) : (
                <span className="ui-plic__hole">{`{${piece.name}}`}</span>
              )}
              {piece.tail}
            </span>
          ),
        )}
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

const Option = memo(function Option({
  id,
  title,
  category,
  tone,
  on,
  focusable,
  pick,
  register,
}: OptionProps): ReactNode {
  const setRef = (element: HTMLDivElement | null): void => {
    register(id, element);
  };
  return (
    <div
      ref={setRef}
      className="ui-plic__option"
      role="option"
      aria-selected={on}
      tabIndex={focusable ? 0 : -1}
      onClick={() => pick(id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          pick(id);
        }
      }}
    >
      <span className="ui-plic__option-title" dir="auto" title={title}>
        {title}
      </span>
      {category ? (
        <span className="ui-plic__tag" data-tone={tone} dir="auto" title={category}>
          {category}
        </span>
      ) : null}
    </div>
  );
});

export function PromptLibrary({
  templates,
  value,
  defaultValue,
  onSelect,
  onUse,
  onCopy,
  title = "Prompts",
  useLabel = "Use prompt",
  className,
}: PromptLibraryProps): ReactNode {
  const id = useId();
  const [innerValue, setInnerValue] = useState(defaultValue ?? templates[0]?.id);
  const currentId = value ?? innerValue;
  const selected = templates.find((entry) => entry.id === currentId) ?? templates[0];
  const [search, setSearch] = useState("");
  const [overrides, setOverrides] = useState<Record<string, Record<string, string>>>({});
  const valuesFor = (template: PromptTemplate): Record<string, string> => ({
    ...defaultValues(template),
    ...overrides[template.id],
  });
  const [flash, setFlash] = useState<{ name: string; n: number } | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [hoverUse, setHoverUse] = useState(false);
  const [toast, setToast] = useState<{ id: number; kind: "copied" | "used" } | null>(null);
  const [announce, setAnnounce] = useState("");
  const toneFor = useMemo(() => {
    const tones = new Map<string, string>();
    for (const entry of templates) {
      if (entry.category && !tones.has(entry.category)) {
        tones.set(entry.category, TONES[tones.size % TONES.length]!);
      }
    }
    return (template: PromptTemplate): string =>
      (template as PromptTemplate & { tone?: string }).tone ??
      tones.get(template.category ?? "") ??
      "gray";
  }, [templates]);

  const needle = search.trim().toLowerCase();
  const filtered = needle
    ? templates.filter((entry) =>
        [entry.title, entry.category ?? "", entry.body].some((text) =>
          text.toLowerCase().includes(needle),
        ),
      )
    : templates;

  const select = (next: string): void => {
    if (next !== currentId) {
      if (value === undefined) setInnerValue(next);
      onSelect?.(next);
    }
  };

  const [outSwap, setOutSwap] = useState<{ id: string; key: number } | null>(null);
  const [lastId, setLastId] = useState(selected?.id);
  if (selected && lastId !== selected.id) {
    if (lastId && !reducedMotion()) setOutSwap({ id: lastId, key: Date.now() });
    setLastId(selected.id);
    setHint(null);
    setFlash(null);
  }
  useEffect(() => {
    if (!outSwap) return undefined;
    const timer = window.setTimeout(() => setOutSwap(null), 260);
    return () => window.clearTimeout(timer);
  }, [outSwap]);
  const outTemplate = outSwap ? templates.find((entry) => entry.id === outSwap.id) : undefined;

  const listRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef(new Map<string, HTMLDivElement>());
  const selectRef = useRef(select);
  // react-doctor-disable-next-line no-ref-current-in-render -- memoized option rows read the latest select through this ref.
  selectRef.current = select;
  const pick = useCallback((next: string) => selectRef.current(next), []);
  const register = useCallback((entryId: string, element: HTMLDivElement | null) => {
    if (element) optionRefs.current.set(entryId, element);
    else optionRefs.current.delete(entryId);
  }, []);

  const [glide, setGlide] = useState({ y: 0, h: 0, on: false, moved: false });
  const optionIds = filtered.map((entry) => entry.id).join("|");
  const selectedVisible = filtered.some((entry) => entry.id === selected?.id);
  useLayoutEffect(() => {
    const measure = (): void => {
      const element = selected ? optionRefs.current.get(selected.id) : undefined;
      setGlide((current) =>
        element
          ? { y: element.offsetTop, h: element.offsetHeight, on: true, moved: current.on }
          : { ...current, on: false, moved: false },
      );
    };
    measure();
    const list = listRef.current;
    if (!list || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [selected?.id, optionIds]);

  const listKey = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (!filtered.length) return;
    const at = filtered.findIndex((entry) => entry.id === selected?.id);
    let next = -1;
    if (event.key === "ArrowDown") next = at < 0 ? 0 : Math.min(filtered.length - 1, at + 1);
    else if (event.key === "ArrowUp") next = at < 0 ? filtered.length - 1 : Math.max(0, at - 1);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = filtered.length - 1;
    else return;
    event.preventDefault();
    select(filtered[next]!.id);
    optionRefs.current.get(filtered[next]!.id)?.focus();
  };

  const searchKey = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "ArrowDown" && filtered.length) {
      event.preventDefault();
      const entry = filtered.find((item) => item.id === selected?.id) ?? filtered[0]!;
      select(entry.id);
      optionRefs.current.get(entry.id)?.focus();
    } else if (event.key === "Escape" && search) {
      event.preventDefault();
      setSearch("");
    }
  };

  const values = selected ? valuesFor(selected) : {};
  const missing = selected ? varsOf(selected.body).filter((name) => !values[name]?.trim()) : [];
  const ready = !!selected && missing.length === 0;
  const composed = selected ? compose(selected.body, values) : "";
  const tokens = useTween(wordsOf(composed), 420);

  const setVar = (name: string, next: string): void => {
    if (!selected) return;
    const templateId = selected.id;
    setOverrides((current) => ({
      ...current,
      [templateId]: { ...valuesFor(selected), ...current[templateId], [name]: next },
    }));
    setFlash((current) => ({ name, n: (current?.n ?? 0) + 1 }));
  };

  const [pulse, setPulse] = useState(0);
  const wasReady = useRef(ready);
  const lastTemplate = useRef(selected?.id);
  useEffect(() => {
    if (ready && !wasReady.current && lastTemplate.current === selected?.id) {
      setPulse((count) => count + 1);
      setAnnounce("All variables filled");
    }
    wasReady.current = ready;
    lastTemplate.current = selected?.id;
  }, [ready, selected?.id]);

  const rootRef = useRef<HTMLDivElement>(null);
  const send = (): void => {
    if (!ready || !selected) return;
    onUse?.(composed, selected, values);
    setToast({ id: Date.now(), kind: "used" });
    setAnnounce(`${selected.title} used`);
  };
  const nextVar = (name: string): void => {
    const inputs = [
      ...(rootRef.current?.querySelectorAll<HTMLInputElement>(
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
      await navigator.clipboard?.writeText(composed);
    } catch {
      // clipboard unavailable
    }
    onCopy?.(composed);
    setToast({ id: Date.now(), kind: "copied" });
    setAnnounce("Prompt copied");
  };

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 1800);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (!announce) return undefined;
    const timer = window.setTimeout(() => setAnnounce(""), 2000);
    return () => window.clearTimeout(timer);
  }, [announce]);

  const estimate = Math.round(tokens);
  let caption: ReactNode = selected ? (
    <>
      ~{numberFormat.format(estimate)} {estimate === 1 ? "token" : "tokens"}
    </>
  ) : null;
  let captionKey = "tokens";
  let captionTone: string | undefined;
  const hinted = hint && selected && varsOf(selected.body).includes(hint) ? hint : null;
  if (toast) {
    caption = toast.kind === "copied" ? "Copied to clipboard" : "Prompt sent";
    captionKey = `${toast.kind}-${toast.id}`;
    captionTone = "ok";
  } else if (hinted) {
    const description = selected?.variables?.[hinted]?.description;
    caption = (
      <>
        <b>{hinted}</b> · {description ?? (values[hinted]?.trim() ? "filled" : "fill this in")}
      </>
    );
    captionKey = `hint-${hinted}`;
  } else if (hoverUse && !ready) {
    caption = `Fill ${missing.length} more to use`;
    captionKey = "missing";
  }

  const glideStyle = {
    transform: `translateY(${glide.y}px)`,
    height: glide.h,
  } as React.CSSProperties;

  return (
    <div
      ref={rootRef}
      className={cn("ui-plic", className)}
      role="group"
      aria-labelledby={`${id}-title`}
    >
      <div className="ui-plic__card">
        <div className="ui-plic__cols">
          <div className="ui-plic__side">
            <div className="ui-plic__side-head">
              <span id={`${id}-title`} className="ui-plic__title" title={title}>
                {title}
              </span>
              <span className="ui-plic__total">{numberFormat.format(templates.length)}</span>
            </div>
            <label className="ui-plic__search" htmlFor={`${id}-search`}>
              <SearchIcon />
              <Input
                unstyled
                id={`${id}-search`}
                type="search"
                value={search}
                placeholder="Search templates"
                aria-label="Search templates"
                aria-controls={`${id}-list`}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={searchKey}
              />
            </label>
            <div
              ref={listRef}
              id={`${id}-list`}
              className="ui-plic__list"
              data-scroll={filtered.length > 12 ? "" : undefined}
              role="listbox"
              aria-label="Templates"
              tabIndex={0}
              onKeyDown={listKey}
            >
              <span
                className="ui-plic__glide"
                aria-hidden="true"
                data-on={glide.on ? "" : undefined}
                data-moved={glide.moved ? "" : undefined}
                style={glideStyle}
              />
              {filtered.map((entry) => {
                const on = entry.id === selected?.id;
                const focusable = on || (!selectedVisible && entry === filtered[0]);
                return (
                  <Option
                    id={entry.id}
                    title={entry.title}
                    category={entry.category}
                    tone={toneFor(entry)}
                    on={on}
                    focusable={focusable}
                    pick={pick}
                    register={register}
                    key={entry.id}
                  />
                );
              })}
              {filtered.length === 0 ? (
                <div className="ui-plic__empty">
                  {templates.length ? "No templates match" : "No templates yet"}
                </div>
              ) : null}
            </div>
          </div>
          <div className="ui-plic__main">
            {outTemplate ? (
              <Panel
                template={outTemplate}
                tone={toneFor(outTemplate)}
                values={valuesFor(outTemplate)}
                flash={null}
                idBase={`${id}-out`}
                out
                key={`out-${outSwap!.key}`}
              />
            ) : null}
            {selected ? (
              <Panel
                template={selected}
                tone={toneFor(selected)}
                values={values}
                flash={flash}
                idBase={id}
                onChange={setVar}
                onHint={setHint}
                onEnter={nextVar}
                key={selected.id}
              />
            ) : null}
          </div>
        </div>
        <div className="ui-plic__foot">
          <span className="ui-plic__caption">
            <Swap id={captionKey} tone={captionTone}>
              {caption}
            </Swap>
          </span>
          <Button
            unstyled
            type="button"
            className="ui-plic__copy"
            onClick={() => void copyPrompt()}
            aria-label="Copy prompt"
            disabled={!selected}
          >
            <span
              className="ui-plic__copy-icon"
              data-done={toast?.kind === "copied" ? "" : undefined}
            >
              {toast?.kind === "copied" ? <DoneIcon key="done" /> : <CopyIcon key="copy" />}
            </span>
            <span className="ui-plic__copy-text">Copy</span>
          </Button>
          <Button
            unstyled
            type="button"
            className="ui-plic__use"
            aria-disabled={!ready}
            data-pulse={pulse ? (pulse % 2 ? "a" : "b") : undefined}
            onClick={send}
            onPointerEnter={() => setHoverUse(true)}
            onPointerLeave={() => setHoverUse(false)}
            onFocus={() => setHoverUse(true)}
            onBlur={() => setHoverUse(false)}
            title={useLabel}
          >
            <span className="ui-plic__use-label">{useLabel}</span>
            <ArrowIcon />
          </Button>
        </div>
      </div>
      <span className="ui-plic__sr" role="status" aria-live="polite">
        {announce}
      </span>
    </div>
  );
}
