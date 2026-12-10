// Pure helpers shared by the capture tools (capture-brief, compare).
// No side effects at module scope: every export is a function of its arguments.

const BASE_RE = /\.(ui-[a-z0-9]+)(?=[\s,:.){[])/g;
const CLASS_RE = /\.(ui-[a-z0-9]+(?:__[A-Za-z0-9-]+|--[A-Za-z0-9-]+)?)/g;

/**
 * The captured component CSS. Every capture is taken from the project's own gallery, so the
 * file is exactly the CSS the page shipped; an empty capture is unusable.
 */
export function ownCss(reference) {
  const css = reference?.css ?? "";
  if (!css.trim()) throw new Error("reference css is empty");
  return css;
}

/** Base class names of the component, e.g. ["ui-agtc"]. */
export function baseOf(css) {
  const found = new Set();
  for (const match of css.matchAll(BASE_RE)) found.add(match[1]);
  if (found.size === 0) throw new Error("no ui-<base> class in component css");
  return [...found];
}

/** Every `ui-<base>__*` / `ui-<base>--mod` class name in the css. */
export function classNames(css) {
  const found = new Set();
  for (const match of css.matchAll(CLASS_RE)) found.add(match[1]);
  return [...found];
}

/** All selectors of all rules, at-rules excluded. */
function selectorsOf(css) {
  const out = [];
  let buffer = "";
  for (const char of css) {
    if (char === "{") {
      const prelude = buffer.trim();
      if (prelude && !prelude.startsWith("@")) out.push(prelude);
      buffer = "";
    } else if (char === "}" || char === ";") {
      buffer = "";
    } else {
      buffer += char;
    }
  }
  return out;
}

/** Deduped `[data-…]` / `[aria-…]` attribute selectors used by the css. */
export function attrSelectors(css) {
  const found = new Set();
  const re = /\[(?:data|aria)-[a-zA-Z0-9-]+(?:\s*[~|^$*]?=\s*(?:"[^"]*"|'[^']*'|[^\]]*))?\]/gi;
  for (const match of css.matchAll(re)) found.add(match[0].replace(/\s+/g, " "));
  return [...found];
}

/** Hover/focus/disabled/:has rule selectors and every @media / @container condition. */
export function stateSelectors(css) {
  const out = new Set();
  const pseudo = /:(hover|focus-visible|focus-within|active|disabled|checked|has\()/;
  for (const selector of selectorsOf(css)) {
    if (pseudo.test(selector)) out.add(selector.replace(/\s+/g, " "));
  }
  for (const match of css.matchAll(/@(media|container)[^{]+/g)) {
    out.add(match[0].trim().replace(/\s+/g, " "));
  }
  return [...out];
}

/** Split a `style="…"` value on top-level semicolons. */
function declarations(style) {
  const out = [];
  let buffer = "";
  let quote = "";
  let depth = 0;
  for (const char of style) {
    if (quote) {
      buffer += char;
      if (char === quote) quote = "";
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      buffer += char;
    } else if (char === "(") {
      depth += 1;
      buffer += char;
    } else if (char === ")") {
      depth -= 1;
      buffer += char;
    } else if (char === ";" && depth === 0) {
      out.push(buffer.trim());
      buffer = "";
    } else {
      buffer += char;
    }
  }
  if (buffer.trim()) out.push(buffer.trim());
  return out.filter(Boolean);
}

/** Inline `--ui-*` custom properties and inline non-custom property names. */
export function inlineVars(html) {
  const vars = {};
  const props = new Set();
  for (const match of html.matchAll(/style="([^"]*)"/g)) {
    for (const declaration of declarations(match[1])) {
      const at = declaration.indexOf(":");
      if (at === -1) continue;
      const name = declaration.slice(0, at).trim().toLowerCase();
      const value = declaration.slice(at + 1).trim();
      if (name.startsWith("--ui-")) vars[name] = value;
      else props.add(name);
    }
  }
  return { vars, props: [...props] };
}

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "param",
  "source",
  "track",
  "wbr",
]);

const RENAMED = {
  class: "className",
  for: "htmlFor",
  tabindex: "tabIndex",
  readonly: "readOnly",
  maxlength: "maxLength",
  minlength: "minLength",
  contenteditable: "contentEditable",
  spellcheck: "spellCheck",
  autocomplete: "autoComplete",
  autofocus: "autoFocus",
  colspan: "colSpan",
  rowspan: "rowSpan",
  crossorigin: "crossOrigin",
  "stroke-width": "strokeWidth",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-dasharray": "strokeDasharray",
  "stroke-dashoffset": "strokeDashoffset",
  "stroke-opacity": "strokeOpacity",
  "stroke-miterlimit": "strokeMiterlimit",
  "fill-rule": "fillRule",
  "fill-opacity": "fillOpacity",
  "clip-rule": "clipRule",
  "clip-path": "clipPath",
  "stop-color": "stopColor",
  "stop-opacity": "stopOpacity",
  "text-anchor": "textAnchor",
  "dominant-baseline": "dominantBaseline",
  "vector-effect": "vectorEffect",
  "shape-rendering": "shapeRendering",
  "alignment-baseline": "alignmentBaseline",
  "font-size": "fontSize",
  "font-family": "fontFamily",
  "font-weight": "fontWeight",
  "xlink:href": "href",
};

function camel(name) {
  return name.replaceAll(/-([a-z0-9])/g, (_, char) => char.toUpperCase());
}

function styleObject(value) {
  const parts = declarations(value).map((declaration) => {
    const at = declaration.indexOf(":");
    if (at === -1) return null;
    const name = declaration.slice(0, at).trim();
    const item = declaration.slice(at + 1).trim();
    const key = name.startsWith("--") ? JSON.stringify(name) : camel(name);
    const shown = /^-?\d+(\.\d+)?$/.test(item) ? item : JSON.stringify(item);
    return `${key}: ${shown}`;
  });
  return `{{ ${parts.filter(Boolean).join(", ")} }}`;
}

function splitAttrs(body) {
  const out = [];
  let i = 0;
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i])) i += 1;
    if (i >= body.length) break;
    const start = i;
    while (i < body.length && !/[\s=]/.test(body[i])) i += 1;
    const name = body.slice(start, i);
    while (i < body.length && /\s/.test(body[i])) i += 1;
    let value = null;
    if (body[i] === "=") {
      i += 1;
      while (i < body.length && /\s/.test(body[i])) i += 1;
      const quote = body[i];
      if (quote === '"' || quote === "'") {
        i += 1;
        const from = i;
        while (i < body.length && body[i] !== quote) i += 1;
        value = body.slice(from, i);
        i += 1;
      } else {
        const from = i;
        while (i < body.length && !/\s/.test(body[i])) i += 1;
        value = body.slice(from, i);
      }
    }
    out.push({ name, value });
  }
  return out;
}

function attributesOf(token) {
  const body = token.replace(/^<[a-zA-Z0-9-]+/, "").replace(/\/?>$/, "");
  const attrs = [];
  for (const { name, value } of splitAttrs(body)) {
    const key = RENAMED[name] ?? name;
    if (name === "style") {
      attrs.push(`style=${styleObject(value ?? "")}`);
    } else if (value === null) {
      attrs.push(key);
    } else {
      attrs.push(`${key}="${value}"`);
    }
  }
  return attrs;
}

function tokenize(html) {
  const tokens = [];
  let i = 0;
  while (i < html.length) {
    if (html.startsWith("<!--", i)) {
      const end = html.indexOf("-->", i);
      i = end === -1 ? html.length : end + 3;
      continue;
    }
    if (html[i] === "<") {
      let j = i + 1;
      let quote = "";
      while (j < html.length) {
        const char = html[j];
        if (quote) {
          if (char === quote) quote = "";
        } else if (char === '"' || char === "'") {
          quote = char;
        } else if (char === ">") {
          break;
        }
        j += 1;
      }
      tokens.push({ kind: "tag", text: html.slice(i, j + 1) });
      i = j + 1;
    } else {
      let j = html.indexOf("<", i);
      if (j === -1) j = html.length;
      tokens.push({ kind: "text", text: html.slice(i, j) });
      i = j;
    }
  }
  return tokens;
}

function textOf(text) {
  if (!/[{}]/.test(text)) return text;
  return `{${JSON.stringify(text)}}`;
}

function print(tree, depth, lines) {
  const pad = "  ".repeat(depth);
  for (const node of tree) {
    if (node.kind === "text") {
      if (!node.text.trim()) continue;
      lines.push(`${pad}${textOf(node.text.trim())}`);
      continue;
    }
    if (node.kind === "raw") {
      lines.push(`${pad}${node.text}`);
      continue;
    }
    const attrs = attributesOf(node.open);
    const name = node.open.match(/^<([a-zA-Z0-9-]+)/)?.[1] ?? "";
    const head = `<${name}${attrs.length ? ` ${attrs.join(" ")}` : ""}`;
    if (node.selfClosing || VOID.has(name)) {
      lines.push(`${pad}${head} />`);
      continue;
    }
    const children = node.children.filter(
      (child) => child.kind !== "text" || child.text.trim() !== "",
    );
    if (children.length === 0) {
      lines.push(`${pad}${head}></${name}>`);
      continue;
    }
    if (children.every((child) => child.kind === "text")) {
      const inner = children.map((child) => textOf(child.text.trim())).join("");
      lines.push(`${pad}${head}>${inner}</${name}>`);
      continue;
    }
    lines.push(`${pad}${head}>`);
    print(children, depth + 1, lines);
    lines.push(`${pad}</${name}>`);
  }
}

/** Captured markup rendered as indented JSX. */
export function jsxOf(html) {
  const root = [];
  const stack = [{ children: root }];
  for (const token of tokenize(html)) {
    if (token.kind === "text") {
      stack.at(-1).children.push({ kind: "text", text: token.text });
      continue;
    }
    const text = token.text;
    if (text.startsWith("</")) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const selfClosing = text.endsWith("/>");
    if (selfClosing) {
      stack.at(-1).children.push({ kind: "tag", open: text, selfClosing: true, children: [] });
      continue;
    }
    const name = text.match(/^<([a-zA-Z0-9-]+)/)?.[1] ?? "";
    const node = { kind: "tag", open: text, selfClosing: false, children: [] };
    stack.at(-1).children.push(node);
    if (!VOID.has(name)) stack.push(node);
  }
  const lines = [];
  print(root, 0, lines);
  return lines.join("\n");
}
