/* A new highlight or layout prop changes the overflow, so those props are re-measure triggers */

import {
  computed,
  defineComponent,
  h,
  ref,
  shallowRef,
  watch,
  type PropType,
  type VNode,
} from "vue";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { highlightCode } from "./highlight";
import "@danzatsu/agent-ui-core/css/code-block/code-block.css";
import { Button } from "@danzatsu/agent-ui-vue/button";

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
  style?: Record<string, string | number | undefined>;
}

const COPY_PATH =
  "M5.5 2A1.5 1.5 0 0 0 4 3.5V4h5A3 3 0 0 1 12 7v5h.5a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 12.5 2h-7ZM3.5 5A1.5 1.5 0 0 0 2 6.5v6A1.5 1.5 0 0 0 3.5 14H9a1.5 1.5 0 0 0 1.5-1.5v-6A1.5 1.5 0 0 0 9 5H3.5Z";
const CHECK_PATH =
  "M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0Zm8.9-1.2a.5.5 0 0 0-.8-.6L7.44 9.23 6.35 8.15a.5.5 0 1 0-.7.7l1.5 1.5a.5.5 0 0 0 .76-.06l2.5-3.5Z";

function Glyph(path: string): VNode {
  return h("svg", { viewBox: "0 0 16 16", "aria-hidden": "true" }, [
    h("path", { d: path, fill: "currentColor" }),
  ]);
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

export const CodeBlock = defineComponent({
  name: "CodeBlock",
  inheritAttrs: false,
  props: {
    code: { type: String, required: true },
    language: { type: String, default: undefined },
    filename: { type: String, default: undefined },
    showLineNumbers: { type: Boolean, default: false },
    highlightLines: { type: Array as PropType<number[]>, default: undefined },
    wrap: { type: Boolean, default: false },
    maxHeight: { type: [Number, String], default: undefined },
    copyable: { type: Boolean, default: true },
    onCopy: { type: Function as PropType<(code: string) => void>, default: undefined },
    className: { type: String, default: undefined },
    style: {
      type: Object as PropType<Record<string, string | number | undefined>>,
      default: undefined,
    },
  },
  setup(props, { attrs }) {
    const copied = shallowRef(false);
    const scrollable = shallowRef(false);
    const scrollRef = shallowRef<HTMLDivElement | null>(null);
    let copiedTimer: ReturnType<typeof setTimeout> | undefined;

    const display = computed(() =>
      props.code.endsWith("\n") ? props.code.slice(0, -1) : props.code,
    );
    const html = computed(() =>
      highlightCode({
        code: props.code,
        language: props.language,
        showLineNumbers: props.showLineNumbers,
        highlightLines: props.highlightLines,
      }),
    );
    const label = computed(() => props.filename ?? props.language);
    const showHead = computed(() => props.copyable || Boolean(props.filename || props.language));

    watch(
      copied,
      (live) => {
        clearTimeout(copiedTimer);
        copiedTimer = undefined;
        if (!live) return;
        copiedTimer = setTimeout(() => {
          copied.value = false;
        }, 1400);
      },
      { flush: "post" },
    );

    watch(
      [html, () => props.wrap, () => props.maxHeight],
      () => {
        const element = scrollRef.value;
        if (!element) return undefined;

        const check = () => {
          const next =
            element.scrollWidth > element.clientWidth + 1 ||
            element.scrollHeight > element.clientHeight + 1;
          scrollable.value = next;
        };

        check();
        if (typeof ResizeObserver === "undefined") return undefined;

        const observer = new ResizeObserver(check);
        observer.observe(element);
        const content = element.firstElementChild;
        if (content) observer.observe(content);
        return () => observer.disconnect();
      },
      { immediate: true, flush: "post" },
    );

    return () => {
      const { class: attrClass, ...rest } = attrs;
      const children: (VNode | null)[] = [];

      if (showHead.value) {
        children.push(
          h("figcaption", { class: "ui-cb__head" }, [
            h("span", { class: "ui-cb__file", title: props.filename ?? undefined }, label.value),
            props.copyable
              ? h(
                  Button,
                  {
                    unstyled: true,
                    type: "button",
                    className: "ui-cb__copy",
                    "data-copied": copied.value ? "" : undefined,
                    "aria-label": copied.value ? "Copied" : "Copy code",
                    title: copied.value ? "Copied" : "Copy code",
                    onClick: () => {
                      void (async () => {
                        if (!(await copyText(props.code))) return;
                        copied.value = true;
                        props.onCopy?.(props.code);
                      })();
                    },
                  },
                  {
                    default: () =>
                      h(
                        "span",
                        {
                          class: "ui-cb__glyphs",
                          "data-copied": copied.value ? "" : undefined,
                          "aria-hidden": "true",
                        },
                        [Glyph(COPY_PATH), Glyph(CHECK_PATH)],
                      ),
                  },
                )
              : null,
          ]),
        );
      }

      children.push(
        h(
          "div",
          {
            ref: scrollRef,
            class: "ui-cb__scroll",
            "data-wrap": props.wrap ? "" : undefined,
            style: { maxHeight: heightOf(props.maxHeight) },
            tabindex: scrollable.value ? 0 : undefined,
            role: scrollable.value ? "region" : undefined,
            "aria-label": scrollable.value ? `${label.value ?? "Code"} code` : undefined,
          },
          [
            html.value
              ? h("div", {
                  class: "ui-cb__html",
                  "data-line-numbers": props.showLineNumbers ? "" : undefined,
                  innerHTML: html.value,
                })
              : h("pre", { class: "ui-cb__plain" }, [h("code", null, display.value)]),
          ],
        ),
      );

      children.push(
        h("span", { class: "ui-cb__status", role: "status" }, copied.value ? "Copied" : ""),
      );

      return h(
        "figure",
        {
          ...rest,
          class: cn("ui-cb", props.className, attrClass as string | undefined),
          style: props.style,
        },
        children,
      );
    };
  },
});
