import fs from "node:fs/promises";
import path from "node:path";

/**
 * Fails when one Angular component drifts from the React package it ports:
 * the same exported symbols, the same subpaths, at least the same tests, and
 * the same CSS side-effect import.
 */
const ROOT = path.resolve(import.meta.dirname, "..");
const MANIFEST = path.join(ROOT, "packages/agent-ui-core/src/manifest.ts");

const manifest = await fs.readFile(MANIFEST, "utf8");
const entries = [...manifest.matchAll(/slug: "([^"]+)",\s*layer: "(primitive|block)",/g)].map(
  (match) => ({ slug: match[1], layer: match[2] }),
);

const dirs = {
  primitive: {
    react: path.join(ROOT, "packages/agent-ui/src"),
    angular: path.join(ROOT, "packages/agent-ui-angular/src"),
    examples: path.join(ROOT, "packages/agent-ui-angular/examples"),
    pages: path.join(ROOT, "packages/agent-ui-angular/pages"),
  },
  block: {
    react: path.join(ROOT, "packages/agent-ui-blocks/src"),
    angular: path.join(ROOT, "packages/agent-ui-blocks-angular/src"),
    examples: path.join(ROOT, "packages/agent-ui-blocks-angular/examples"),
    pages: path.join(ROOT, "packages/agent-ui-blocks-angular/pages"),
  },
};

const problems = [];
const count = (text) => [...text.matchAll(/\bit\(/g)].length;

const read = async (file) => {
  try {
    return await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
};

for (const { slug, layer } of entries) {
  const react = dirs[layer].react;
  const angular = dirs[layer].angular;
  const examples = dirs[layer].examples;
  const pages = dirs[layer].pages;

  const reactIndex = await read(path.join(react, slug, "index.ts"));
  const angularIndex = await read(path.join(angular, slug, "index.ts"));
  if (angularIndex === null) problems.push(`${slug}: missing src/${slug}/index.ts`);
  else if (angularIndex !== reactIndex) {
    problems.push(`${slug}: index.ts differs from the React package`);
  }

  const impl = await read(path.join(angular, slug, `${slug}.ts`));
  if (impl === null) {
    problems.push(`${slug}: missing src/${slug}/${slug}.ts`);
  } else if (!impl.includes(`@danzatsu/agent-ui-core/css/${slug}/${slug}.css`)) {
    problems.push(`${slug}: no CSS side-effect import`);
  }

  const tests = (await fs.readdir(path.join(angular, slug)).catch(() => [])).filter((name) =>
    name.endsWith(".test.ts"),
  );
  if (tests.length === 0) problems.push(`${slug}: no Angular test file`);

  const reactTests = (await fs.readdir(path.join(react, slug)).catch(() => [])).filter((name) =>
    name.endsWith(".test.tsx"),
  );
  let reactCases = 0;
  let angularCases = 0;
  for (const name of reactTests)
    reactCases += count((await read(path.join(react, slug, name))) ?? "");
  for (const name of tests)
    angularCases += count((await read(path.join(angular, slug, name))) ?? "");
  if (angularCases < reactCases) {
    problems.push(`${slug}: ${angularCases} Angular cases, React has ${reactCases}`);
  }

  const catalog = await read(path.join(ROOT, "packages/site/src/examples/catalog.ts"));
  const block = catalog?.match(new RegExp(`"${slug}": \\[([^\\]]*)\\]`))?.[1] ?? "";
  const ids = [...block.matchAll(/id: "([^"]+)"/g)].map((match) => match[1]);
  for (const id of ids) {
    const file = await read(path.join(examples, slug, `${id}.ts`));
    if (file === null) problems.push(`${slug}: missing examples/${slug}/${id}.ts`);
  }

  const page = await read(path.join(pages, `${slug}.ts`));
  if (page === null) problems.push(`${slug}: missing pages/${slug}.ts`);
  else if (!page.includes(`selector: "dz-page"`))
    problems.push(`${slug}: page selector is not dz-page`);
}

if (problems.length) {
  console.error(problems.slice(0, 300).join("\n"));
  if (problems.length > 300) console.error(`... and ${problems.length - 300} more`);
  process.exit(1);
}
console.log(`${entries.length} Angular components match the React packages`);
