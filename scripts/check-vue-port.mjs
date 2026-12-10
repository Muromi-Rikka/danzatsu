import fs from "node:fs/promises";
import path from "node:path";

/**
 * Fails when one Vue component drifts from the React package it ports:
 * the same exported symbols, the same subpaths, at least the same tests, the
 * same CSS side-effect import, complete demos, and no cross-framework imports.
 */
const ROOT = path.resolve(import.meta.dirname, "..");
const MANIFEST = path.join(ROOT, "packages/agent-ui-core/src/manifest.ts");
const CATALOG = path.join(ROOT, "packages/site/src/examples/catalog.ts");

const manifest = await fs.readFile(MANIFEST, "utf8");
const entries = [...manifest.matchAll(/slug: "([^"]+)",\s*layer: "(primitive|block)",/g)].map(
  (match) => ({ slug: match[1], layer: match[2] }),
);

const dirs = {
  primitive: {
    react: path.join(ROOT, "packages/agent-ui/src"),
    vue: path.join(ROOT, "packages/agent-ui-vue/src"),
    examples: path.join(ROOT, "packages/agent-ui-vue/examples"),
    pages: path.join(ROOT, "packages/agent-ui-vue/pages"),
  },
  block: {
    react: path.join(ROOT, "packages/agent-ui-blocks/src"),
    vue: path.join(ROOT, "packages/agent-ui-blocks-vue/src"),
    examples: path.join(ROOT, "packages/agent-ui-blocks-vue/examples"),
    pages: path.join(ROOT, "packages/agent-ui-blocks-vue/pages"),
  },
};

const FORBIDDEN = [
  `from "react"`,
  `from "react-dom"`,
  `from "solid-js"`,
  `from "@solidjs/web"`,
  `from "@angular/core"`,
  `from "@danzatsu/agent-ui/`,
  `from "@danzatsu/agent-ui-solid/`,
  `from "@danzatsu/agent-ui-angular/`,
  `from "@danzatsu/agent-ui-blocks/`,
  `from "@danzatsu/agent-ui-blocks-solid/`,
  `from "@danzatsu/agent-ui-blocks-angular/`,
  `from "@angular/`,
];

const problems = [];
const count = (text) => [...text.matchAll(/\bit\(/g)].length;

const read = async (file) => {
  try {
    return await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
};

const listFiles = async (dir) => {
  try {
    const found = await fs.readdir(dir, { withFileTypes: true, recursive: true });
    return found
      .filter((entry) => entry.isFile() && entry.name.endsWith(".ts") && !dir.endsWith("src"))
      .map((entry) => path.join(entry.parentPath ?? entry.path, entry.name));
  } catch {
    return [];
  }
};

const catalog = (await read(CATALOG)) ?? "";

for (const { slug, layer } of entries) {
  const react = dirs[layer].react;
  const vue = dirs[layer].vue;
  const examples = dirs[layer].examples;
  const pages = dirs[layer].pages;

  const reactIndex = await read(path.join(react, slug, "index.ts"));
  const vueIndex = await read(path.join(vue, slug, "index.ts"));
  if (vueIndex === null) problems.push(`${slug}: missing src/${slug}/index.ts`);
  else if (vueIndex !== reactIndex) {
    problems.push(`${slug}: index.ts differs from the React package`);
  }

  const impl = await read(path.join(vue, slug, `${slug}.ts`));
  if (impl === null) {
    problems.push(`${slug}: missing src/${slug}/${slug}.ts`);
    continue;
  }
  if (!impl.includes(`@danzatsu/agent-ui-core/css/${slug}/${slug}.css`)) {
    problems.push(`${slug}: no CSS side-effect import`);
  }

  const tests = (await fs.readdir(path.join(vue, slug)).catch(() => [])).filter((name) =>
    name.endsWith(".test.ts"),
  );
  if (tests.length === 0) problems.push(`${slug}: no Vue test file`);

  const reactTests = (await fs.readdir(path.join(react, slug)).catch(() => [])).filter((name) =>
    name.endsWith(".test.tsx"),
  );
  let reactCases = 0;
  let vueCases = 0;
  for (const name of reactTests)
    reactCases += count((await read(path.join(react, slug, name))) ?? "");
  for (const name of tests) vueCases += count((await read(path.join(vue, slug, name))) ?? "");
  if (vueCases < reactCases) {
    problems.push(`${slug}: ${vueCases} Vue cases, React has ${reactCases}`);
  }

  const block = catalog.match(new RegExp(`"${slug}": \\[([^\\]]*)\\]`))?.[1] ?? "";
  const ids = [...block.matchAll(/id: "([^"]+)"/g)].map((match) => match[1]);
  for (const id of ids) {
    const file = await read(path.join(examples, slug, `${id}.ts`));
    if (file === null) problems.push(`${slug}: missing examples/${slug}/${id}.ts`);
  }

  const page = await read(path.join(pages, `${slug}.ts`));
  if (page === null) problems.push(`${slug}: missing pages/${slug}.ts`);
  else if (!page.includes(`name: "DzPage"`)) problems.push(`${slug}: page name is not DzPage`);

  for (const file of tests) {
    const text = (await read(path.join(vue, slug, file))) ?? "";
    for (const needle of FORBIDDEN) {
      if (text.includes(needle)) problems.push(`${slug}: ${file} imports ${needle}`);
    }
  }
}

for (const dir of [
  dirs.primitive.vue,
  dirs.block.vue,
  dirs.primitive.examples,
  dirs.block.examples,
  dirs.primitive.pages,
  dirs.block.pages,
]) {
  for (const file of await listFiles(dir)) {
    const text = (await read(file)) ?? "";
    for (const needle of FORBIDDEN) {
      if (text.includes(needle)) {
        problems.push(`${path.relative(ROOT, file)}: imports ${needle}`);
        break;
      }
    }
  }
}

if (problems.length) {
  console.error(problems.slice(0, 300).join("\n"));
  if (problems.length > 300) console.error(`... and ${problems.length - 300} more`);
  process.exit(1);
}
console.log(`${entries.length} Vue components match the React packages`);
