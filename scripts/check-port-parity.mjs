import fs from "node:fs/promises";
import path from "node:path";

/**
 * Fails when a port drifts from the React package it mirrors in ways the
 * per-framework scripts never looked at: props members, `ui-*` class tokens,
 * `aria-*`/`data-*` attributes, `--ui-*` variables, literal SVG paths and
 * test titles have to survive into Solid, Angular and Vue.
 *
 * React stays the spec source. A port may add tokens of its own (Angular aria
 * inputs, Solid/Vue `ref`, framework host styles); it may not drop React's.
 */
const ROOT = path.resolve(import.meta.dirname, "..");
const MANIFEST = path.join(ROOT, "packages/agent-ui-core/src/manifest.ts");

const manifest = await fs.readFile(MANIFEST, "utf8");
const entries = [...manifest.matchAll(/slug: "([^"]+)",\s*layer: "(primitive|block)",/g)].map(
  (match) => ({ slug: match[1], layer: match[2] }),
);

const roots = {
  primitive: {
    react: path.join(ROOT, "packages/agent-ui/src"),
    solid: path.join(ROOT, "packages/agent-ui-solid/src"),
    angular: path.join(ROOT, "packages/agent-ui-angular/src"),
    vue: path.join(ROOT, "packages/agent-ui-vue/src"),
  },
  block: {
    react: path.join(ROOT, "packages/agent-ui-blocks/src"),
    solid: path.join(ROOT, "packages/agent-ui-blocks-solid/src"),
    angular: path.join(ROOT, "packages/agent-ui-blocks-angular/src"),
    vue: path.join(ROOT, "packages/agent-ui-blocks-vue/src"),
  },
};

const PORTS = ["solid", "angular", "vue"];

/** Props the ports express with their own composition idiom instead. */
const BINDING_PROPS = new Set(["children", "asChild", "render", "ref"]);

/** React prop ⇢ port prop: Solid binds the class prop as `class`. */
const PROP_ALIASES = { solid: { className: "class" } };

/** Framework names that show up as `ui-*`-shaped strings but are not classes. */
const IGNORED_TOKENS = new Set(["ui-sdk", "ui-solid", "ui-vue", "ui-angular"]);

/**
 * Test titles whose React case has no port counterpart by design: the port
 * exercises the same behaviour through a framework idiom. Keys are
 * `slug|port|title`, the value names the idiom. Keep this empty unless the
 * port genuinely has no equivalent assertion.
 */
const PORT_TEST_TITLE_ALLOW = new Map([
  // No `ref` in Angular: the component instance implements `InlineDiffHandle`
  // (`packages/agent-ui-blocks-angular/src/inline-diff/inline-diff.ts:365`), so the
  // handle case is covered as "undoes an accept-all through the handle in one step".
  [
    "inline-diff|angular|undoes an accept-all through the ref in one step",
    "component instance handle",
  ],
  // Angular buttons keep their own `<button uiButton>` root and project content
  // through `<ng-content>` (`packages/agent-ui-angular/src/button/button.ts:38`):
  // there is no root-replacement face for `asChild`.
  ["button|angular|renders the single child element when asChild is set", "content projection"],
]);

const read = async (file) => {
  try {
    return await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
};

const problems = [];
const report = (slug, port, message) => problems.push(`${slug} [${port}]: ${message}`);

/** Drops `//` and `/* *\/` comments without touching string contents. */
const stripComments = (text) => {
  let out = "";
  let quote = null;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];
    if (quote) {
      out += char;
      if (char === "\\") {
        out += next ?? "";
        index += 1;
      } else if (char === quote) {
        quote = null;
      }
      continue;
    }
    if (char === '"' || char === "'" || char === "`") {
      quote = char;
      out += char;
      continue;
    }
    if (char === "/" && next === "/") {
      while (index < text.length && text[index] !== "\n") index += 1;
      out += "\n";
      continue;
    }
    if (char === "/" && next === "*") {
      index += 2;
      while (index < text.length && !(text[index] === "*" && text[index + 1] === "/")) index += 1;
      index += 1;
      continue;
    }
    out += char;
  }
  return out;
};

/** `export type` / `export interface` / `export const …` stay; re-exports go. */
const REEXPORT = /^export\s*(?:type\s*)?(?:[*-]|\{)/;
const COMPLETE_IMPORT =
  /(?:\bfrom\s*"[^"]*"|\bfrom\s*'[^']*'|\bimport\s*"[^"]*"|\bimport\s*'[^']*')\s*;?\s*$/;
const COMPLETE_EXPORT = /\}\s*;?\s*$/;

/** Drops `import …` / `export … from` statements, keeping local declarations. */
const stripModuleLines = (text) => {
  const lines = text.split("\n");
  const kept = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const trimmed = line.trimStart();
    if (/^import\b/.test(trimmed) || REEXPORT.test(trimmed)) {
      let statement = line;
      const complete = () =>
        COMPLETE_IMPORT.test(statement) ||
        (COMPLETE_EXPORT.test(statement) && statement.includes("}")) ||
        statement.trimEnd().endsWith(";");
      while (index + 1 < lines.length && !complete()) {
        index += 1;
        statement += `\n${lines[index]}`;
      }
      continue;
    }
    kept.push(line);
  }
  return kept.join("\n");
};

/** Implementation source: every non-test, non-`index.ts` file of a component. */
const readImpl = async (packageRoot, slug) => {
  const dir = path.join(packageRoot, slug);
  const names = await fs.readdir(dir).catch(() => []);
  const wanted = names.filter(
    (name) =>
      name !== "index.ts" && /\.(?:ts|tsx)$/.test(name) && !/\.test\.(?:ts|tsx)$/.test(name),
  );
  const texts = await Promise.all(wanted.map((name) => read(path.join(dir, name))));
  return texts.reduce((all, text) => all + (text ?? ""), "");
};

/**
 * A port may keep a helper outside the component directory (`src/lib/highlight.ts`
 * in Angular, `src/lib/css.ts` in every port); markup produced there still counts.
 */
const readSharedLib = async (packageRoot) => {
  const dir = path.join(packageRoot, "lib");
  const found = await fs.readdir(dir, { withFileTypes: true, recursive: true }).catch(() => []);
  const files = found
    .filter(
      (entry) =>
        entry.isFile() &&
        /\.(?:ts|tsx)$/.test(entry.name) &&
        !/\.test\.(?:ts|tsx)$/.test(entry.name),
    )
    .map((entry) => path.join(entry.parentPath ?? entry.path, entry.name));
  const texts = await Promise.all(files.map((file) => read(file)));
  return texts.reduce((all, text) => all + (text ?? ""), "");
};

const readTests = async (packageRoot, slug) => {
  const dir = path.join(packageRoot, slug);
  const names = (await fs.readdir(dir).catch(() => [])).filter((name) =>
    /\.test\.(?:ts|tsx)$/.test(name),
  );
  const texts = await Promise.all(names.map((name) => read(path.join(dir, name))));
  return texts.reduce((all, text) => all + (text ?? ""), "");
};

const tokenInfo = (text) => {
  const full = new Set();
  const prefixes = new Set();
  for (const match of text.matchAll(/ui-[a-zA-Z0-9]+(?:__[a-zA-Z0-9-]+)?/g)) {
    const before = text.slice(Math.max(0, match.index - 3), match.index);
    if (before.endsWith("@") || before.endsWith("data-") || before.endsWith("--")) continue;
    const token = match[0];
    if (IGNORED_TOKENS.has(token)) continue;
    if (token.endsWith("-")) prefixes.add(token.slice(0, -1));
    else full.add(token);
  }
  return { full, prefixes };
};

const missingTokens = (reactText, portText) => {
  const spec = tokenInfo(reactText);
  const port = tokenInfo(portText);
  const ports = [...port.full, ...port.prefixes];
  const missing = [];
  for (const token of spec.full) if (!port.full.has(token)) missing.push(token);
  for (const prefix of spec.prefixes) {
    if (!ports.some((token) => token.startsWith(prefix))) missing.push(`${prefix}*`);
  }
  return missing;
};

/** Shiki transformer names (`danzatsu:aria-hide-line-numbers`) are not attributes. */
const attributeTokens = (text) =>
  new Set(
    [...text.matchAll(/\b(?:aria|data)-[a-z-]+/g)]
      .filter((match) => text[match.index - 1] !== ":")
      .map((match) => match[0]),
  );

/** `aria-label` ⇢ `ariaLabel`: Angular binds the same attribute through an input. */
const camelCase = (attribute) =>
  attribute.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());

/** `--ui-ackc-` is a template prefix; a port only needs a matching variable. */
const variableInfo = (text) => {
  const full = new Set();
  const prefixes = new Set();
  for (const match of text.matchAll(/--ui-[a-zA-Z0-9-]+/g)) {
    const variable = match[0];
    if (variable.endsWith("-")) prefixes.add(variable.slice(0, -1));
    else full.add(variable);
  }
  return { full, prefixes };
};

const missingVariables = (reactText, portText) => {
  const spec = variableInfo(reactText);
  const port = variableInfo(portText);
  const ports = [...port.full, ...port.prefixes];
  const missing = [];
  for (const variable of spec.full) if (!port.full.has(variable)) missing.push(variable);
  for (const prefix of spec.prefixes) {
    if (!ports.some((variable) => variable.startsWith(prefix))) missing.push(`${prefix}*`);
  }
  return missing;
};

/** Explicit members of every `export interface <Name>Props { … }` block. */
const propMembers = (text) => {
  const names = new Set();
  for (const match of text.matchAll(/export\s+interface\s+[A-Za-z0-9_$]+Props\b[^{}]{0,400}\{/g)) {
    let depth = 1;
    let quote = null;
    let start = match.index + match[0].length;
    for (let index = start; index < text.length; index += 1) {
      const char = text[index];
      if (quote) {
        if (char === "\\") index += 1;
        else if (char === quote) quote = null;
        continue;
      }
      if (char === '"' || char === "'" || char === "`") {
        quote = char;
        continue;
      }
      if (char === "{") depth += 1;
      if (char === "}") {
        depth -= 1;
        if (depth === 0) {
          const body = text.slice(start, index);
          for (const member of body.matchAll(
            /(?:^|;)\s*(?:readonly\s+)?([A-Za-z_$][A-Za-z0-9_$]*)\??\s*:/g,
          )) {
            names.add(member[1]);
          }
          break;
        }
      }
    }
  }
  for (const name of BINDING_PROPS) names.delete(name);
  return names;
};

const literalPaths = (text) => {
  const found = new Set();
  for (const match of text.matchAll(/\bd\s*(?:=|:|")\s*"[^"]{20,}"/g)) {
    const value = match[0].slice(match[0].indexOf('"') + 1, -1);
    if (!value.includes("${") && /^M[0-9 .,\-MmAaCcHhLlQqSsTtVvZz]+$/.test(value.trim())) {
      found.add(value);
    }
  }
  return found;
};

const testTitles = (text) => {
  const titles = new Set();
  for (const match of text.matchAll(/\bit\s*\(\s*"((?:[^"\\]|\\.)*)"\s*,/g)) titles.add(match[1]);
  for (const match of text.matchAll(/\bit\s*\(\s*'((?:[^'\\]|\\.)*)'\s*,/g)) titles.add(match[1]);
  return titles;
};

for (const { slug, layer } of entries) {
  const reactText = await readImpl(roots[layer].react, slug);
  const reactTests = await readTests(roots[layer].react, slug);
  const reactImpl = stripModuleLines(stripComments(reactText));

  const specAttributes = attributeTokens(reactImpl);
  const specProps = propMembers(reactImpl);
  const specPaths = [...literalPaths(reactImpl)];
  const specTitles = testTitles(stripComments(reactTests));

  for (const port of PORTS) {
    const portImpl = stripModuleLines(
      stripComments(
        (await readImpl(roots[layer][port], slug)) + (await readSharedLib(roots[layer][port])),
      ),
    );

    for (const token of missingTokens(reactImpl, portImpl)) {
      report(slug, port, `missing ui- token ${token}`);
    }
    const portAttributes = attributeTokens(portImpl);
    for (const attribute of specAttributes) {
      const bound =
        portAttributes.has(attribute) ||
        (port === "angular" && new RegExp(`\\b${camelCase(attribute)}\\b`).test(portImpl));
      if (!bound) report(slug, port, `missing attribute ${attribute}`);
    }
    for (const variable of missingVariables(reactImpl, portImpl)) {
      report(slug, port, `missing variable ${variable}`);
    }
    for (const name of specProps) {
      const boundName = PROP_ALIASES[port]?.[name] ?? name;
      if (!new RegExp(`\\b${boundName.replaceAll("$", "\\$")}\\b`).test(portImpl)) {
        report(slug, port, `missing props member ${name}`);
      }
    }
    for (const literal of specPaths) {
      if (!portImpl.includes(literal)) {
        report(slug, port, `missing SVG path ${literal.slice(0, 40)}…`);
      }
    }

    const portTests = stripComments(await readTests(roots[layer][port], slug));
    for (const title of specTitles) {
      const key = `${slug}|${port}|${title}`;
      if (PORT_TEST_TITLE_ALLOW.has(key)) continue;
      if (!portTests.includes(title)) report(slug, port, `missing test title "${title}"`);
    }
  }
}

if (problems.length) {
  console.error(problems.slice(0, 500).join("\n"));
  if (problems.length > 500) console.error(`... and ${problems.length - 500} more`);
  console.error(`${problems.length} port parity problems`);
  process.exit(1);
}
console.log(`${entries.length} components × ${PORTS.length} ports parity ok`);
