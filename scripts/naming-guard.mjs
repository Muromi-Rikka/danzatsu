// Fails when stale vocabulary survives in shipped code.
//   bun scripts/naming-guard.mjs
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parseSync } from "oxc-parser";
import { staleIdentifier } from "./naming-map.mjs";

const ROOTS = [
  "packages/agent-ui-core/src",
  "packages/agent-ui-core/css",
  "packages/agent-ui/src",
  "packages/agent-ui-blocks/src",
  "packages/agent-ui-solid/src",
  "packages/agent-ui-blocks-solid/src",
  "packages/agent-ui-solid/examples",
  "packages/agent-ui-blocks-solid/examples",
  "packages/agent-ui-angular/src",
  "packages/agent-ui-blocks-angular/src",
  "packages/agent-ui-angular/examples",
  "packages/agent-ui-blocks-angular/examples",
  "packages/agent-ui-angular/pages",
  "packages/agent-ui-blocks-angular/pages",
  "packages/agent-ui-vue/src",
  "packages/agent-ui-blocks-vue/src",
  "packages/agent-ui-vue/examples",
  "packages/agent-ui-blocks-vue/examples",
  "packages/agent-ui-vue/pages",
  "packages/agent-ui-blocks-vue/pages",
  "apps/gallery/src",
  "packages/site/src",
  "apps/website/src",
];
const EXPORT_NAMES = [
  ...(await readFile("packages/agent-ui-core/src/manifest.ts", "utf8")).matchAll(
    /exportName: "([^"]+)"/g,
  ),
].map((match) => match[1]);
const IDENTITY = ["AgentComponentEntry", ...EXPORT_NAMES];

async function walk(dir, extension, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walk(path, extension, out);
    else if (extension.test(entry.name)) out.push(path);
  }
  return out;
}

const problems = [];

function lineOf(text, position) {
  let line = 1;
  for (let index = 0; index < position; index += 1) if (text[index] === "\n") line += 1;
  return line;
}

function check(node, parent, grandparent, text) {
  const { type, name } = node;
  if (!name) return false;
  if (type === "JSXIdentifier" && (name.startsWith("data-") || name.startsWith("aria-"))) {
    return false;
  }
  if (name.includes("-")) return false;
  if (
    name === "pop" &&
    parent?.type === "MemberExpression" &&
    parent.property === node &&
    grandparent?.type === "CallExpression"
  ) {
    return false;
  }
  // A key that mirrors a retained string value (`data-*` contract, state word) stays.
  if (
    (parent?.type === "Property" ||
      parent?.type === "TSPropertySignature" ||
      parent?.type === "PropertyDefinition") &&
    parent.key === node &&
    !parent.shorthand &&
    new RegExp(`["'\`]${name}["'\`]`).test(text)
  ) {
    return false;
  }
  if (IDENTITY.some((identity) => name.startsWith(identity))) return false;
  return staleIdentifier(name);
}

function visit(node, parent, grandparent, text, file) {
  if (!node || typeof node !== "object") return;
  if (
    (node.type === "Identifier" || node.type === "JSXIdentifier") &&
    check(node, parent, grandparent, text)
  ) {
    problems.push(`${file}:${lineOf(text, node.start)} ${node.name}`);
  }
  for (const [key, value] of Object.entries(node)) {
    if (key === "parent" || key === "scope") continue;
    if (Array.isArray(value)) {
      for (const child of value) visit(child, node, parent, text, file);
    } else if (value && typeof value === "object" && typeof value.type === "string") {
      visit(value, node, parent, text, file);
    }
  }
}

for (const root of ROOTS) {
  for (const file of await walk(root, /\.(ts|tsx)$/)) {
    const text = await readFile(file, "utf8");
    const parsed = parseSync(file, text);
    for (const error of parsed.errors) {
      problems.push(`${file}: parse error ${error.message}`);
    }
    visit(parsed.program, null, null, text, file);
  }
}

if (problems.length) {
  process.stdout.write(`${problems.slice(0, 400).join("\n")}\n`);
  if (problems.length > 400) process.stdout.write(`... and ${problems.length - 400} more\n`);
  process.stdout.write(`${problems.length} naming problems\n`);
  process.exit(1);
}
process.stdout.write("naming clean\n");
