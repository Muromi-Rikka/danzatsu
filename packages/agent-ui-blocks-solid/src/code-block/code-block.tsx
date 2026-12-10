/* oxlint-disable react/exhaustive-effect-dependencies -- a new highlight or layout prop changes the overflow, so those props are re-measure triggers */

import { createEffect, createMemo, createSignal } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { highlightCode } from "./highlight";
import "@danzatsu/agent-ui-core/css/code-block/code-block.css";
import { Button } from "@danzatsu/agent-ui-solid/button";

export interface CodeBlockProps {
  /** The code – copied exactly as given; one trailing newline isn't shown as an empty line. */
  code: string;
  /** Shiki language id or a common alias: ts, tsx, js, jsx, json, bash, sh, python… Unknown languages are plain text. */
  language?: string;
  /** Shown in the header instead of the language; long names end in … with the full name as a tooltip. */
  filename?: string;
  /** Numbers in front of every line; hidden from screen readers and not selectable. */
  showLineNumbers?: boolean;
  /** Lines to mark, counted from 1; out-of-range and non-integer values are ignored. */
  highlightLines?: number[];
  /** Wrap long lines instead of scrolling sideways. */
  wrap?: boolean;
  /** After this height the code scrolls inside: number is px, a string is used as given. */
  maxHeight?: number | string;
  /** The copy button; without it and without a filename or language there is no header. */
  copyable?: boolean;
  /** Called after the code was copied, e.g. to show a toast. */
  onCopy?: (code: string) => void;
  /** On the root <figure>. */
  className?: string;
  /** On the root <figure>. */
  style?: JSX.CSSProperties;
}

const COPY_PATH =
  "M5.5 2A1.5 1.5 0 0 0 4 3.5V4h5A3 3 0 0 1 12 7v5h.5a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 12.5 2h-7ZM3.5 5A1.5 1.5 0 0 0 2 6.5v6A1.5 1.5 0 0 0 3.5 14H9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 9 5H3.5Z";
const CHECK_PATH =
  "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z";

function Glyph(props: { path: string }): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d={props.path} fill="currentColor" />
    </svg>
  );
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers and non-secure contexts
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area);
    area.select();
    const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
    area.remove();
    return ok;
  }
}

function heightOf(maxHeight: number | string | undefined): string | undefined {
  if (maxHeight === undefined) return undefined;
  return typeof maxHeight === "number" ? `${maxHeight}px` : maxHeight;
}

export function CodeBlock(props: CodeBlockProps): JSX.Element {
  const [copied, setCopied] = createSignal(false);
  const [scrollable, setScrollable] = createSignal(false);
  let scroll: HTMLDivElement | undefined;

  const display = createMemo(() => {
    const code = props.code;
    return code.endsWith("\n") ? code.slice(0, -1) : code;
  });
  const html = createMemo(() =>
    highlightCode({
      code: props.code,
      language: props.language,
      showLineNumbers: props.showLineNumbers,
      highlightLines: props.highlightLines,
    }),
  );
  const label = () => (props.filename === undefined ? props.language : props.filename);
  const wrap = () => (props.wrap === undefined ? false : props.wrap);
  const showLineNumbers = () =>
    props.showLineNumbers === undefined ? false : props.showLineNumbers;
  const copyable = () => (props.copyable === undefined ? true : props.copyable);

  createEffect(
    () => [copied()] as const,
    ([wasCopied]) => {
      if (!wasCopied) return undefined;
      const timer = window.setTimeout(() => setCopied(() => false), 1400);
      return () => window.clearTimeout(timer);
    },
  );

  createEffect(
    () => [html(), wrap(), props.maxHeight] as const,
    () => {
      const element = scroll;
      if (!element) return undefined;

      const check = () => {
        const next =
          element.scrollWidth > element.clientWidth + 1 ||
          element.scrollHeight > element.clientHeight + 1;
        setScrollable((previous) => (previous === next ? previous : next));
      };

      check();
      if (typeof ResizeObserver === "undefined") return undefined;

      const observer = new ResizeObserver(check);
      observer.observe(element);
      const content = element.firstElementChild;
      if (content) observer.observe(content);
      return () => observer.disconnect();
    },
  );

  const showHead = () => copyable() || Boolean(props.filename || props.language);

  return (
    <figure class={cn("ui-cb", props.className)} style={props.style}>
      {showHead() ? (
        <figcaption class="ui-cb__head">
          <span
            class="ui-cb__file"
            title={props.filename === undefined ? undefined : props.filename}
          >
            {label()}
          </span>
          {copyable() ? (
            <Button
              unstyled
              type="button"
              class="ui-cb__copy"
              data-copied={copied() ? "" : undefined}
              aria-label={copied() ? "Copied" : "Copy code"}
              title={copied() ? "Copied" : "Copy code"}
              onClick={() => {
                void (async () => {
                  if (!(await copyText(props.code))) return;
                  setCopied(() => true);
                  props.onCopy?.(props.code);
                })();
              }}
            >
              <span
                class="ui-cb__glyphs"
                data-copied={copied() ? "" : undefined}
                aria-hidden="true"
              >
                <Glyph path={COPY_PATH} />
                <Glyph path={CHECK_PATH} />
              </span>
            </Button>
          ) : null}
        </figcaption>
      ) : null}
      <div
        ref={(node) => {
          scroll = node;
        }}
        class="ui-cb__scroll"
        data-wrap={wrap() ? "" : undefined}
        style={{ "max-height": heightOf(props.maxHeight) }}
        tabindex={scrollable() ? 0 : undefined}
        role={scrollable() ? "region" : undefined}
        aria-label={scrollable() ? `${label() ?? "Code"} code` : undefined}
      >
        {html() ? (
          <div
            class="ui-cb__html"
            data-line-numbers={showLineNumbers() ? "" : undefined}
            innerHTML={html() ?? undefined}
          />
        ) : (
          <pre class="ui-cb__plain">
            <code>{display()}</code>
          </pre>
        )}
      </div>
      <span class="ui-cb__status" role="status">
        {copied() ? "Copied" : ""}
      </span>
    </figure>
  );
}
