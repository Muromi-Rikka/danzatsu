import { createHighlighterCoreSync } from "shiki/core";
import type { HighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import type { ShikiTransformer } from "shiki";
import { transformerMetaHighlight, transformerRenderLineNumber } from "@shikijs/transformers";
import typescript from "@shikijs/langs/typescript";
import tsx from "@shikijs/langs/tsx";
import javascript from "@shikijs/langs/javascript";
import jsx from "@shikijs/langs/jsx";
import json from "@shikijs/langs/json";
import shellscript from "@shikijs/langs/shellscript";
import python from "@shikijs/langs/python";
import githubLight from "@shikijs/themes/github-light";
import githubDark from "@shikijs/themes/github-dark";

/** Languages compiled into the bundle; anything else falls back to plain text. */
export const CODE_LANGUAGES = [
  "typescript",
  "tsx",
  "javascript",
  "jsx",
  "json",
  "shellscript",
  "python",
] as const;

export const CODE_THEMES = { light: "github-light", dark: "github-dark" } as const;

const LANG_ALIASES: Record<string, string> = {
  ts: "typescript",
  typescript: "typescript",
  tsx: "tsx",
  js: "javascript",
  javascript: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  jsx: "jsx",
  json: "json",
  jsonc: "json",
  bash: "shellscript",
  sh: "shellscript",
  shell: "shellscript",
  zsh: "shellscript",
  python: "python",
  py: "python",
};

const LINE_NUMBER_CLASS = "ui-cb__ln";
const HIGHLIGHT_CLASS = "ui-cb__hl";
const CACHE_LIMIT = 64;

let highlighter: HighlighterCore | null = null;

function getHighlighter(): HighlighterCore {
  return (highlighter ??= createHighlighterCoreSync({
    themes: [githubLight, githubDark],
    langs: [typescript, tsx, javascript, jsx, json, shellscript, python],
    engine: createJavaScriptRegexEngine(),
  }));
}

function resolveLanguage(language: string | undefined): string {
  const key = language?.trim().toLowerCase();
  if (key) {
    const alias = LANG_ALIASES[key];
    if (alias) return alias;
    if (getHighlighter().getLoadedLanguages().includes(key)) return key;
  }
  return "text";
}

/** Screen readers skip the line-number spans; they only aid the eye. */
const hideLineNumbers: ShikiTransformer = {
  name: "danzatsu:aria-hide-line-numbers",
  enforce: "post",
  line(node) {
    for (const child of node.children) {
      if (child.type !== "element") continue;
      const className = child.properties.class;
      if (
        className === LINE_NUMBER_CLASS ||
        (Array.isArray(className) && className.includes(LINE_NUMBER_CLASS))
      ) {
        child.properties["aria-hidden"] = "true";
        return node;
      }
    }
    return node;
  },
};

export interface HighlightInput {
  code: string;
  language?: string;
  showLineNumbers?: boolean;
  highlightLines?: number[];
}

const cache = new Map<string, string>();

/** Returns Shiki's <pre> HTML, or null only on an unexpected engine failure. */
export function highlightCode(input: HighlightInput): string | null {
  const display = input.code.endsWith("\n") ? input.code.slice(0, -1) : input.code;
  const lang = resolveLanguage(input.language);
  const lineCount = display.split("\n").length;
  const marks = [
    ...new Set(
      (input.highlightLines ?? []).filter(
        (line) => Number.isInteger(line) && line >= 1 && line <= lineCount,
      ),
    ),
  ].toSorted((a, b) => a - b);
  const lineNumbers = Boolean(input.showLineNumbers);
  const key = `${lang}|${lineNumbers ? 1 : 0}|${marks.join(",")}|${display}`;

  const hit = cache.get(key);
  if (hit !== undefined) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }

  const transformers: ShikiTransformer[] = [];
  if (lineNumbers)
    transformers.push(transformerRenderLineNumber({ classLineNumber: LINE_NUMBER_CLASS }));
  if (marks.length > 0) transformers.push(transformerMetaHighlight({ className: HIGHLIGHT_CLASS }));

  const html = render(display, lang, marks, transformers);
  if (html === null) return null;

  cache.set(key, html);
  if (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  return html;
}

function render(
  display: string,
  lang: string,
  marks: number[],
  transformers: ShikiTransformer[],
): string | null {
  const run = (resolved: string): string =>
    getHighlighter().codeToHtml(display, {
      lang: resolved,
      themes: CODE_THEMES,
      defaultColor: false,
      tabindex: false,
      meta: marks.length > 0 ? { __raw: `{${marks.join(",")}}` } : undefined,
      transformers: transformers.length > 0 ? [...transformers, hideLineNumbers] : [],
    });

  try {
    return run(lang);
  } catch {
    if (lang === "text") return null;
    try {
      return run("text");
    } catch {
      return null;
    }
  }
}
