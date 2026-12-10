// Prints everything needed to inspect one captured component: node scripts/capture-brief.mjs <slug>
// Read-only. Consumes the capture in .reference/<slug>.json.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import {
  attrSelectors,
  baseOf,
  classNames,
  inlineVars,
  jsxOf,
  ownCss,
  stateSelectors,
} from "./capture-data.mjs";

const slug = process.argv[2];
if (!slug) {
  process.stderr.write("usage: node scripts/capture-brief.mjs <slug>\n");
  process.exit(1);
}

const require = createRequire(import.meta.url);
const reference = require(`../.reference/${slug}.json`);
if (reference.error) {
  process.stderr.write(`capture failed for ${slug}: ${reference.error}\n`);
  process.exit(1);
}

const css = ownCss(reference);
const bases = baseOf(css);
const classes = classNames(css);
const inHtml = new Set(classes.filter((name) => reference.html.includes(name)));
const htmlClasses = [...reference.html.matchAll(/class="([^"]*)"/g)].flatMap((match) =>
  match[1].split(/\s+/).filter(Boolean),
);
const stateClasses = classes.filter((name) => !inHtml.has(name));
const inline = inlineVars(reference.html);
const metrics = reference.metrics ?? {};
const width = Number.parseFloat(metrics.width ?? "");

const out = [];
const push = (...lines) => out.push(...lines);

push("--- META ---");
push(`slug: ${slug}`);
push(`base: ${bases.join(" ")}`);
push(
  `capture root: ${
    reference.html
      .match(/^<([a-zA-Z0-9-]+) class="([^"]*)"/)
      ?.slice(1)
      .join(" .") ?? "?"
  }`,
);
push(`capture width: ${Number.isFinite(width) ? width : "?"}px  height: ${metrics.height ?? "?"}`);
push(`html classes: ${new Set(htmlClasses).size}  css classes: ${classes.length}`);
const missingBase = bases.filter(
  (name) => !reference.html.includes(`${name}"`) && !reference.html.includes(`${name} `),
);
if (missingBase.length) {
  push(
    `WARNING capture starts below the real root: ${missingBase.join(", ")} not on the captured element — rebuild the shell from the css class list.`,
  );
}
push("");

push("--- METRICS ---");
for (const [key, value] of Object.entries(metrics)) push(`${key}: ${value}`);
push("");

push("--- CSS ---");
push(css.trim());
push("");

push(
  "--- CLASSES (in css, not in the capture — states and variants that must still be reachable) ---",
);
for (const name of stateClasses) push(name);
push("");

push("--- ATTRS ---");
for (const selector of attrSelectors(css)) push(selector);
push("");
push("--- PSEUDO / MEDIA ---");
for (const selector of stateSelectors(css)) push(selector);
push("");

push("--- INLINE VARS ---");
for (const [name, value] of Object.entries(inline.vars)) push(`${name}: ${value}`);
push(`inline props: ${inline.props.join(", ") || "-"}`);
push("");

push("--- HTML AS JSX ---");
push(jsxOf(reference.html));
push("");

push("--- OURS ---");
try {
  const manifest = readFileSync("packages/agent-ui-core/src/manifest.ts", "utf8");
  const entries = [...manifest.matchAll(/slug: "([^"]+)",\s*layer: "(primitive|block)",/g)];
  const LAYER = new Map(entries.map((match) => [match[1], match[2]]));
  const dir =
    LAYER.get(slug) === "block" ? "packages/agent-ui-blocks/src" : "packages/agent-ui/src";
  const tsx = readFileSync(`${dir}/${slug}/${slug}.tsx`, "utf8");
  const cssFile = readFileSync(`packages/agent-ui-core/css/${slug}/${slug}.css`, "utf8");
  push(
    `lines: tsx ${tsx.split("\n").length}  css ${cssFile.split("\n").length}  test ${
      readFileSync(`${dir}/${slug}/${slug}.test.tsx`, "utf8").split("\n").length
    }`,
  );
  const imports = [...tsx.matchAll(/from "(\.\.\/lib\/[^"]+)"/g)].map((match) => match[1]);
  push(`lib imports: ${[...new Set(imports)].join(", ") || "-"}`);
} catch (error) {
  push(`no current port: ${error.message}`);
}

process.stdout.write(`${out.join("\n")}\n`);
