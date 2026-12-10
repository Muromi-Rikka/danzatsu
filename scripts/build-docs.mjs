// Generates the component documentation from the source: props, defaults,
// keyboard keys, accessibility attributes, motion and responsive breakpoints.
// English text lands in the i18n source files; the Chinese docs come from the
// hand-written zh catalogs and fail loudly when a key is missing.
//   bun scripts/build-docs.mjs
import fs from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { createInstance } from "i18next";
import { parseSync } from "oxc-parser";
import { EXAMPLES } from "../packages/site/src/examples/catalog.ts";

function formatContent() {
  const result = spawnSync(
    "bunx",
    [
      "oxfmt",
      "--write",
      "packages/site/src/content",
      "packages/site/src/i18n/content",
      "packages/site/src/i18n/locales",
    ],
    { stdio: "inherit", shell: process.platform === "win32" },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "packages/agent-ui/src");
const BLOCKS_SRC = path.join(ROOT, "packages/agent-ui-blocks/src");
const CSS_SRC = path.join(ROOT, "packages/agent-ui-core/css");
const OUT = path.join(ROOT, "packages/site/src/content");
const DOCS_OUT = path.join(OUT, "docs");
const DOCS_ZH_OUT = path.join(OUT, "zh/docs");
const LOCALES_OUT = path.join(ROOT, "packages/site/src/i18n/locales");
const CONTENT_OUT = path.join(ROOT, "packages/site/src/i18n/content");
const EXAMPLES_DIR = path.join(ROOT, "packages/site/src/examples");

const writeJson = (file, value) => fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
const readJson = async (file, fallback) => {
  try {
    return JSON.parse(await fs.readFile(file, "utf8"));
  } catch {
    return fallback;
  }
};

const manifestText = await fs.readFile(
  path.join(ROOT, "packages/agent-ui-core/src/manifest.ts"),
  "utf8",
);
const manifestAst = parseSync("manifest.ts", manifestText);
const manifestExport = manifestAst.program.body.find(
  (node) =>
    node.type === "ExportNamedDeclaration" &&
    node.declaration?.type === "VariableDeclaration" &&
    node.declaration.declarations[0]?.id?.name === "AGENT_COMPONENTS",
);
const literalOf = (object, key) =>
  object.properties.find((property) => property.key?.name === key)?.value;
const entries = manifestExport.declaration.declarations[0].init.elements.map((object) => ({
  slug: literalOf(object, "slug").value,
  layer: literalOf(object, "layer").value,
  title: literalOf(object, "title").value,
  exportName: literalOf(object, "exportName").value,
  summary: literalOf(object, "summary").value,
}));
if (entries.length === 0) throw new Error("No manifest entries found");

// The group table is read from nav.ts as source text: importing it would pull
// the browser-only i18n runtime into this build script.
const navAst = parseSync(
  "nav.ts",
  await fs.readFile(path.join(ROOT, "packages/site/src/nav.ts"), "utf8"),
);
const groupsExport = navAst.program.body.find(
  (node) =>
    node.type === "ExportNamedDeclaration" &&
    node.declaration?.type === "VariableDeclaration" &&
    node.declaration.declarations[0]?.id?.name === "GROUPS",
);
const groupsInit =
  groupsExport.declaration.declarations[0].init.type === "TSAsExpression"
    ? groupsExport.declaration.declarations[0].init.expression
    : groupsExport.declaration.declarations[0].init;
const GROUPS = groupsInit.elements.map((object) => ({
  id: literalOf(object, "id").value,
  from: literalOf(object, "from").value,
  to: literalOf(object, "to").value,
}));

const ORDER = entries.map((entry) => entry.slug);
const GROUP_OF = new Map();
for (const group of GROUPS) {
  for (const slug of ORDER.slice(group.from, group.to)) GROUP_OF.set(slug, group);
}

const KEY_ACTIONS = [
  ["Enter", "Activates the focused element."],
  ["Space", "Activates the focused element."],
  ["Escape", "Closes the open panel."],
  ["ArrowUp", "Moves selection up."],
  ["ArrowDown", "Moves selection down."],
  ["ArrowLeft", "Moves selection left."],
  ["ArrowRight", "Moves selection right."],
  ["Home", "Jumps to the first item."],
  ["End", "Jumps to the last item."],
];

const KEY_ACTION_KEYS = {
  Enter: "keyboard.enter",
  Space: "keyboard.space",
  Escape: "keyboard.escape",
  ArrowUp: "keyboard.arrowUp",
  ArrowDown: "keyboard.arrowDown",
  ArrowLeft: "keyboard.arrowLeft",
  ArrowRight: "keyboard.arrowRight",
  Home: "keyboard.home",
  End: "keyboard.end",
};

const TYPE_ESCAPE = (text) =>
  text.replaceAll("|", "\\|").replaceAll("\n", " ").replace(/\s+/g, " ").trim();

const sentence = (text) =>
  text
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

function describe(name, typeText) {
  if (name === "className") return "Extra class names.";
  if (name === "children") return "Content inside.";
  if (name === "now") return "Clock in milliseconds.";
  if (name === "title") return "Heading text.";
  if (name === "labels") return "Text overrides for the built-in strings.";
  if (name.startsWith("on") && name.length > 2 && name[2] === name[2].toUpperCase()) {
    return `Handler for ${sentence(name.slice(2))}.`;
  }
  if (name.startsWith("default") && name.length > 7) {
    return `Initial ${sentence(name.slice(7))}.`;
  }
  if (/^(render|format)([A-Z])/.test(name)) {
    return `Formats ${sentence(name.replace(/^(render|format)/, ""))}.`;
  }
  if (typeText === "boolean") return `Whether ${sentence(name)}.`;
  return `The ${sentence(name)}.`;
}

function literalAt(source, node) {
  if (!node) return null;
  const text = source.slice(node.start, node.end);
  if (
    /^(?:true|false|null|undefined|[-+]?\d[\d_]*(?:\.\d+)?|"[^"]*"|'[^']*'|`[^`]*`|\{.*\}|\[.*\])$/s.test(
      text,
    )
  ) {
    return text;
  }
  return null;
}

function propsOf(source, slug, exportName) {
  const parsed = parseSync(`${slug}.tsx`, source);
  const propsName = `${exportName}Props`;
  let members = null;
  for (const node of parsed.program.body) {
    const declaration = node.declaration ?? node;
    if (declaration.type === "TSInterfaceDeclaration" && declaration.id?.name === propsName) {
      members = declaration.body.body;
    }
    if (
      declaration.type === "TSTypeAliasDeclaration" &&
      declaration.id?.name === propsName &&
      declaration.typeAnnotation?.type === "TSTypeLiteral"
    ) {
      members = declaration.typeAnnotation.members;
    }
  }
  if (!members) throw new Error(`${slug}: no ${propsName} declaration`);
  const interfaces = parsed.program.body
    .map((node) => node.declaration ?? node)
    .filter((declaration) => declaration.type === "TSInterfaceDeclaration")
    .filter((declaration) => declaration.id?.name !== propsName);

  const defaults = new Map();
  for (const node of parsed.program.body) {
    const declaration = node.declaration ?? node;
    if (declaration.type !== "FunctionDeclaration" || declaration.id?.name !== exportName) continue;
    const parameter = declaration.params?.[0];
    if (parameter?.type !== "ObjectPattern") continue;
    for (const property of parameter.properties) {
      if (property.type !== "Property" || property.computed) continue;
      const key = property.key?.type === "Identifier" ? property.key.name : null;
      if (!key || property.value?.type !== "AssignmentPattern") continue;
      const value = literalAt(source, property.value.right);
      if (value !== null) defaults.set(key, value);
    }
  }

  const rows = [];
  const typeOf = (member) =>
    member.typeAnnotation?.typeAnnotation
      ? TYPE_ESCAPE(
          source.slice(
            member.typeAnnotation.typeAnnotation.start,
            member.typeAnnotation.typeAnnotation.end,
          ),
        )
      : "unknown";
  for (const member of members) {
    if (member.type !== "TSPropertySignature" || member.key?.type !== "Identifier") continue;
    const name = member.key.name;
    const typeText = typeOf(member);
    rows.push({
      name,
      type: typeText,
      default: defaults.get(name) ?? "",
      description: describe(name, typeText),
    });
  }
  for (const declaration of interfaces) {
    for (const member of declaration.body.body) {
      if (member.type !== "TSPropertySignature" || member.key?.type !== "Identifier") continue;
      const name = member.key.name;
      const typeText = typeOf(member);
      rows.push({
        name: `${declaration.id.name}.${name}`,
        type: typeText,
        default: "",
        description: describe(name, typeText),
      });
    }
  }
  return rows;
}

async function componentFiles(slug) {
  const dir = path.join(CSS_SRC, slug);
  const files = await fs.readdir(dir);
  return files.filter((file) => file.endsWith(".css")).map((file) => path.join(dir, file));
}

const stripComments = (css) => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** Index of the `}` closing the `{` at `openIndex`; quoted braces are skipped. */
function matchBrace(text, openIndex) {
  let depth = 0;
  for (let index = openIndex; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"' || char === "'") {
      index += 1;
      while (index < text.length && text[index] !== char) {
        if (text[index] === "\\") index += 1;
        index += 1;
      }
      continue;
    }
    if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return text.length - 1;
}

function removeRanges(text, ranges) {
  if (ranges.length === 0) return text;
  let out = "";
  let cursor = 0;
  for (const [start, end] of ranges.toSorted((left, right) => left[0] - right[0])) {
    if (start > cursor) out += text.slice(cursor, start);
    cursor = Math.max(cursor, end);
  }
  return out + text.slice(cursor);
}

const normalizeSpace = (value) => value.replace(/\s+/g, " ").trim();

/** Split at top-level separators only, so `cubic-bezier(...)` stays whole. */
function splitOutside(text, isSeparator) {
  const parts = [];
  let buffer = "";
  let depth = 0;
  let quote = "";
  for (const char of text) {
    if (quote) {
      buffer += char;
      if (char === quote) quote = "";
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      buffer += char;
      continue;
    }
    if (char === "(" || char === "[") depth += 1;
    if (char === ")" || char === "]") depth -= 1;
    if (depth === 0 && isSeparator(char)) {
      if (buffer.trim()) parts.push(buffer.trim());
      buffer = "";
      continue;
    }
    buffer += char;
  }
  if (buffer.trim()) parts.push(buffer.trim());
  return parts;
}

const splitCommas = (value) => splitOutside(value, (char) => char === ",");
const splitTokens = (value) => splitOutside(value, (char) => /\s/.test(char));

function declarationsOf(text) {
  const declarations = [];
  for (const match of text.matchAll(/([a-z-]+)\s*:\s*([^;}]+)/gi)) {
    if (match[2].trim()) declarations.push(normalizeSpace(`${match[1]}: ${match[2]}`));
  }
  return declarations;
}

/**
 * Pull `prefers-reduced-motion` blocks out of the CSS: their declarations are a
 * fallback list of their own, not part of the animation/query spec.
 */
function reducedMotion(css) {
  const declarations = new Set();
  const ranges = [];
  for (const match of css.matchAll(
    /@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)\s*\{/gi,
  )) {
    const open = match.index + match[0].length - 1;
    const close = matchBrace(css, open);
    for (const declaration of declarationsOf(css.slice(open + 1, close))) {
      declarations.add(declaration);
    }
    ranges.push([match.index, close + 1]);
  }
  return {
    base: removeRanges(css, ranges),
    reduced: [...declarations].toSorted((left, right) => left.localeCompare(right)),
  };
}

const byName = (left, right) => left.name.localeCompare(right.name);
const itemKey = (item) => JSON.stringify([item.name, item.detail ?? ""]);

/** Sort by name then detail, then drop identical rows. */
function sortItems(items) {
  return items
    .toSorted(
      (left, right) =>
        Number(!left.detail) - Number(!right.detail) ||
        byName(left, right) ||
        (left.detail ?? "").localeCompare(right.detail ?? ""),
    )
    .filter((item, index, all) => index === 0 || itemKey(item) !== itemKey(all[index - 1]));
}

function accessibilityGroups(source) {
  const values = (pattern) => {
    const found = new Set();
    for (const match of source.matchAll(pattern)) found.add(match[1]);
    return found;
  };

  const roles = [...values(/role="([^"]+)"/g)].map((name) => ({ name }));
  const labels = [...values(/aria-label="([^"]+)"/g)].map((name) => ({ name }));

  const tokens = new Set();
  for (const match of source.matchAll(/aria-[a-z-]+="[^"]+"/g)) tokens.add(match[0]);
  const attributes = [...tokens]
    .filter((token) => !token.startsWith("aria-label="))
    .map((name) => ({ name }));

  return [
    { key: "roles", items: sortItems(roles) },
    { key: "attributes", items: sortItems(attributes) },
    { key: "labels", items: sortItems(labels) },
  ].filter((group) => group.items.length > 0);
}

function motionGroups(baseCss, reducedDecls) {
  const keyframes = new Set();
  for (const match of baseCss.matchAll(/@keyframes\s+([\w-]+)/g)) keyframes.add(match[1]);

  const animations = [];
  for (const match of baseCss.matchAll(/(?:^|;|\{)\s*(animation(?:-[a-z]+)?)\s*:\s*([^;}]+)/gi)) {
    const property = match[1].toLowerCase();
    if (property !== "animation") {
      animations.push({ name: property, detail: normalizeSpace(match[2]) });
      continue;
    }
    for (const item of splitCommas(match[2])) {
      const tokens = splitTokens(item);
      const hit = tokens.findIndex((token) => keyframes.has(token));
      if (hit === -1) {
        animations.push({ name: normalizeSpace(item) });
        continue;
      }
      const rest = normalizeSpace(tokens.filter((_, index) => index !== hit).join(" "));
      animations.push(rest ? { name: tokens[hit], detail: rest } : { name: tokens[hit] });
    }
  }

  const transitions = [];
  for (const match of baseCss.matchAll(/(?:^|;|\{)\s*(transition(?:-[a-z]+)?)\s*:\s*([^;}]+)/gi)) {
    const property = match[1].toLowerCase();
    if (property !== "transition") {
      transitions.push({ name: property, detail: normalizeSpace(match[2]) });
      continue;
    }
    for (const item of splitCommas(match[2])) {
      const [head, ...rest] = splitTokens(item);
      if (!head) continue;
      const detail = normalizeSpace(rest.join(" "));
      transitions.push(detail ? { name: head, detail } : { name: head });
    }
  }

  return [
    { key: "keyframes", items: sortItems([...keyframes].map((name) => ({ name }))) },
    { key: "animations", items: sortItems(animations) },
    { key: "transitions", items: sortItems(transitions) },
    { key: "reduced", items: reducedDecls.map((name) => ({ name })) },
  ].filter((group) => group.items.length > 0);
}

function responsiveGroups(base) {
  const queries = [];
  const seen = new Set();
  for (const match of base.matchAll(/@(media|container)\s*([^{]*)\{/gi)) {
    const kind = match[1].toLowerCase();
    const prelude = normalizeSpace(match[2]);
    if (!prelude) continue;
    const id = `@${kind} ${prelude}`;
    if (seen.has(id)) continue;
    seen.add(id);
    queries.push({ kind, prelude });
  }

  const items = { viewport: [], container: [], input: [], other: [] };
  for (const query of queries) {
    if (query.kind === "container") {
      const width = query.prelude.match(/max-width:\s*([\d.]+)px/i);
      items.container.push({
        name: width ? `≤ ${width[1]}px` : query.prelude,
        detail: `@container ${query.prelude}`,
        order: width ? Number(width[1]) : Number.POSITIVE_INFINITY,
      });
      continue;
    }

    const labels = [];
    let min = null;
    let max = null;
    let isInput = false;
    for (const atom of query.prelude.matchAll(/\(\s*([^()]+)\s*\)/g)) {
      const condition = normalizeSpace(atom[1]);
      const lower = condition.toLowerCase();
      const width = lower.match(/(min|max)-width:\s*([\d.]+)px/);
      if (width) {
        if (width[1] === "min") min = Number(width[2]);
        else max = Number(width[2]);
        continue;
      }
      const pointer = lower.match(/pointer:\s*(coarse|fine)/);
      if (pointer) {
        labels.push(`${pointer[1]} pointer`);
        isInput = true;
        continue;
      }
      const hover = lower.match(/hover:\s*(none|hover)/);
      if (hover) {
        labels.push(hover[1] === "none" ? "no hover" : "hover");
        isInput = true;
        continue;
      }
      const orientation = lower.match(/orientation:\s*(portrait|landscape)/);
      if (orientation) {
        labels.push(orientation[1]);
        continue;
      }
      labels.push(condition);
    }

    const widthLabel =
      min !== null && max !== null
        ? `${min}–${max}px`
        : max !== null
          ? `≤ ${max}px`
          : min !== null
            ? `≥ ${min}px`
            : "";
    const name = [widthLabel, ...labels].filter(Boolean).join(" · ") || query.prelude;
    const group = isInput ? "input" : min !== null || max !== null ? "viewport" : "other";
    items[group].push({
      name,
      detail: `@media ${query.prelude}`,
      order: max ?? min ?? Number.POSITIVE_INFINITY,
    });
  }

  const byWidth = (left, right) => left.order - right.order || byName(left, right);
  return [
    { key: "viewport", items: items.viewport.toSorted(byWidth) },
    { key: "container", items: items.container.toSorted(byWidth) },
    { key: "input", items: items.input.toSorted(byName) },
    { key: "other", items: items.other.toSorted(byName) },
  ]
    .filter((group) => group.items.length > 0)
    .map((group) => ({
      key: group.key,
      items: group.items.map(({ name, detail }) => ({ name, detail })),
    }));
}

function sectionsOf(source, css) {
  const keys = new Set();
  for (const match of source.matchAll(/\.key\s*(?:===|!==)\s*"([^"]+)"/g)) keys.add(match[1]);
  const keyboard = [...keys].flatMap((key) => {
    const found = KEY_ACTIONS.find(([name]) => name === key);
    return found ? [`- ${found[0]}: ${found[1]}`] : [];
  });

  const { base, reduced } = reducedMotion(stripComments(css));

  return {
    keyboard,
    accessibility: accessibilityGroups(source),
    motion: motionGroups(base, reduced),
    responsive: responsiveGroups(base),
  };
}

function relatedOf(slug) {
  const group = GROUP_OF.get(slug);
  const pool = group ? ORDER.slice(group.from, group.to) : ORDER;
  const index = pool.indexOf(slug);
  const related = [];
  for (let offset = 1; offset < pool.length && related.length < 4; offset += 1) {
    related.push(pool[(index + offset) % pool.length]);
  }
  return related;
}

const components = {};
const examples = {};
for (const entry of entries) {
  components[entry.slug] = { summary: entry.summary };
}
for (const [slug, cases] of Object.entries(EXAMPLES)) {
  examples[slug] = Object.fromEntries(cases.map((item) => [item.id, item.title]));
}

await fs.mkdir(path.join(LOCALES_OUT, "en"), { recursive: true });
await writeJson(path.join(LOCALES_OUT, "en/components.json"), components);
await writeJson(path.join(LOCALES_OUT, "en/examples.json"), examples);

await fs.rm(DOCS_OUT, { recursive: true, force: true });
await fs.rm(DOCS_ZH_OUT, { recursive: true, force: true });
await fs.mkdir(DOCS_OUT, { recursive: true });
await fs.mkdir(DOCS_ZH_OUT, { recursive: true });

const enProps = {};
const built = [];
for (const entry of entries) {
  const { slug, exportName } = entry;
  const srcDir = entry.layer === "block" ? BLOCKS_SRC : SRC;
  const source = await fs.readFile(path.join(srcDir, slug, `${slug}.tsx`), "utf8");
  const cssFiles = await componentFiles(slug);
  const css = (await Promise.all(cssFiles.map((file) => fs.readFile(file, "utf8")))).join("\n");

  const props = propsOf(source, slug, exportName);
  for (const row of props) enProps[`${slug}.${row.name}`] = row.description;

  const firstExample = EXAMPLES[slug]?.[0];
  if (!firstExample) throw new Error(`${slug}: no example in catalog`);
  const example = await fs.readFile(
    path.join(EXAMPLES_DIR, slug, `${firstExample.id}.tsx`),
    "utf8",
  );
  const usageBody = `\`\`\`tsx\n${example.trimEnd()}\n\`\`\``;

  const scans = sectionsOf(source, css);
  built.push({ slug, props, scans, usageBody, related: relatedOf(slug) });
}

await fs.mkdir(path.join(CONTENT_OUT, "en"), { recursive: true });
await writeJson(path.join(CONTENT_OUT, "en/props.json"), enProps);

const enDocs = await readJson(path.join(LOCALES_OUT, "en/docs.json"), {});
const zhDocs = await readJson(path.join(LOCALES_OUT, "zh/docs.json"), {});
const zhProps = await readJson(path.join(CONTENT_OUT, "zh/props.json"), {});
const usageEn = await readJson(path.join(CONTENT_OUT, "en/usage.json"), {});
const usageZh = await readJson(path.join(CONTENT_OUT, "zh/usage.json"), {});

const bulletCount = (text) =>
  (text ?? "").split("\n").filter((line) => line.trim().startsWith("- ")).length;

const propsI18n = createInstance();
await propsI18n.init({
  lng: "en",
  fallbackLng: false,
  defaultNS: "props",
  ns: ["props"],
  keySeparator: false,
  resources: { en: { props: enProps }, zh: { props: zhProps } },
  interpolation: { escapeValue: false },
  initAsync: false,
});

const docsI18n = createInstance();
await docsI18n.init({
  lng: "en",
  fallbackLng: false,
  defaultNS: "docs",
  ns: ["docs"],
  resources: { en: { docs: enDocs }, zh: { docs: zhDocs } },
  interpolation: { escapeValue: false },
  initAsync: false,
});

const missing = [];
const zh = (key, ns) => {
  const full = `${ns}:${key}`;
  const value = ns === "props" ? propsI18n.t(full, { lng: "zh" }) : docsI18n.t(full, { lng: "zh" });
  if (!value || value === full || value === key) {
    missing.push(full);
    return "";
  }
  return value;
};

for (const item of built) {
  const { slug, props, scans, usageBody, related } = item;
  const usage = usageEn[slug];
  const usageLocalized = usageZh[slug];
  if (!usage?.when || !usage?.whenNot || !usageLocalized?.when || !usageLocalized?.whenNot) {
    throw new Error(`${slug}: missing usage entry in en/usage.json or zh/usage.json`);
  }
  for (const [lang, entry] of [
    ["en", usage],
    ["zh", usageLocalized],
  ]) {
    for (const field of ["when", "whenNot"]) {
      const count = bulletCount(entry[field]);
      if (count < 2 || count > 6) {
        throw new Error(`${slug}: usage ${lang}.${field} has ${count} bullets`);
      }
    }
  }

  const propsBody = [
    "| Name | Type | Default | Description |",
    "| --- | --- | --- | --- |",
    ...props.map(
      (row) =>
        `| ${row.name} | \`${row.type}\` | ${row.default ? `\`${row.default}\`` : ""} | ${row.description} |`,
    ),
  ].join("\n");

  const sections = [
    { title: "When to use", body: usage.when },
    { title: "When not to use", body: usage.whenNot },
    { title: "Usage", body: usageBody },
    { title: "Props", body: propsBody },
  ];
  if (scans.keyboard.length) sections.push({ title: "Keyboard", body: scans.keyboard.join("\n") });
  if (scans.accessibility.length) {
    sections.push({ title: "Accessibility", groups: scans.accessibility });
  }
  if (scans.motion.length) sections.push({ title: "Motion", groups: scans.motion });
  if (scans.responsive.length) {
    sections.push({ title: "Responsive", groups: scans.responsive });
  }

  const doc = { slug, related, requirements: ["React 19"], sections };
  await writeJson(path.join(DOCS_OUT, `${slug}.json`), doc);

  const zhPropsBody = [
    `| ${zh("table.name", "docs")} | ${zh("table.type", "docs")} | ${zh("table.default", "docs")} | ${zh("table.description", "docs")} |`,
    "| --- | --- | --- | --- |",
    ...props.map(
      (row) =>
        `| ${row.name} | \`${row.type}\` | ${row.default ? `\`${row.default}\`` : ""} | ${zh(`${slug}.${row.name}`, "props")} |`,
    ),
  ].join("\n");

  const zhKeyboard = scans.keyboard.map((row) => {
    const column = row.slice(2, row.indexOf(": "));
    const key = KEY_ACTION_KEYS[column];
    return key ? `- ${column}: ${zh(key, "docs")}` : row;
  });

  const zhSections = [
    { title: "When to use", body: usageLocalized.when },
    { title: "When not to use", body: usageLocalized.whenNot },
    { title: "Usage", body: usageBody },
    { title: "Props", body: zhPropsBody },
  ];
  if (zhKeyboard.length) zhSections.push({ title: "Keyboard", body: zhKeyboard.join("\n") });
  if (scans.accessibility.length) {
    zhSections.push({ title: "Accessibility", groups: scans.accessibility });
  }
  if (scans.motion.length) zhSections.push({ title: "Motion", groups: scans.motion });
  if (scans.responsive.length) {
    zhSections.push({ title: "Responsive", groups: scans.responsive });
  }

  await writeJson(path.join(DOCS_ZH_OUT, `${slug}.json`), {
    slug,
    related,
    requirements: ["React 19"],
    sections: zhSections,
  });
}

if (missing.length) {
  throw new Error(`missing zh translations (${missing.length}):\n${missing.join("\n")}`);
}

formatContent();
console.log(`Wrote ${built.length} documents (en + zh) and their i18n sources to ${OUT}`);
