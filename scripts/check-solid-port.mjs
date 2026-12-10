import fs from "node:fs/promises";
import path from "node:path";

/**
 * Fails when the Solid port drifts from the React package it mirrors.
 *
 * The public surface is the contract: every component's `index.ts` has to be a
 * byte-identical copy, every component and test has to exist, and the Solid
 * tests may not drop cases the React tests cover.
 */
const ROOT = path.resolve(import.meta.dirname, "..");
const REACT = path.join(ROOT, "packages/agent-ui/src");
const SOLID = path.join(ROOT, "packages/agent-ui-solid/src");
const REACT_BLOCKS = path.join(ROOT, "packages/agent-ui-blocks/src");
const SOLID_BLOCKS = path.join(ROOT, "packages/agent-ui-blocks-solid/src");
const MANIFEST = path.join(ROOT, "packages/agent-ui-core/src/manifest.ts");

const manifest = await fs.readFile(MANIFEST, "utf8");
const entries = [...manifest.matchAll(/slug: "([^"]+)",\s*layer: "(primitive|block)",/g)].map(
  (match) => ({ slug: match[1], layer: match[2] }),
);

const problems = [];

const read = async (file) => {
  try {
    return await fs.readFile(file, "utf8");
  } catch {
    return null;
  }
};

const count = (text) => [...text.matchAll(/\bit\(/g)].length;

for (const { slug, layer } of entries) {
  const react = layer === "block" ? REACT_BLOCKS : REACT;
  const solid = layer === "block" ? SOLID_BLOCKS : SOLID;
  const reactIndex = await read(path.join(react, slug, "index.ts"));
  const solidIndex = await read(path.join(solid, slug, "index.ts"));
  if (solidIndex === null) {
    problems.push(`${slug}: missing src/${slug}/index.ts`);
  } else if (solidIndex !== reactIndex) {
    problems.push(`${slug}: index.ts differs from the React package`);
  }

  if ((await read(path.join(solid, slug, `${slug}.tsx`))) === null) {
    problems.push(`${slug}: missing src/${slug}/${slug}.tsx`);
  }

  const reactTests = (await fs.readdir(path.join(react, slug))).filter((name) =>
    name.endsWith(".test.tsx"),
  );
  const solidTests = (await fs.readdir(path.join(solid, slug)).catch(() => [])).filter((name) =>
    name.endsWith(".test.tsx"),
  );
  if (solidTests.length === 0) {
    problems.push(`${slug}: no Solid test file`);
    continue;
  }
  for (const name of reactTests) {
    if (!solidTests.includes(name)) problems.push(`${slug}: missing src/${slug}/${name}`);
  }
  let reactCases = 0;
  let solidCases = 0;
  for (const name of reactTests)
    reactCases += count((await read(path.join(react, slug, name))) ?? "");
  for (const name of solidTests)
    solidCases += count((await read(path.join(solid, slug, name))) ?? "");
  if (solidCases < reactCases) {
    problems.push(`${slug}: ${solidCases} Solid cases, React has ${reactCases}`);
  }
}

if (problems.length > 0) {
  process.stdout.write(`${problems.slice(0, 400).join("\n")}\n`);
  if (problems.length > 400) process.stdout.write(`... and ${problems.length - 400} more\n`);
  process.stdout.write(`${problems.length} solid port problems\n`);
  process.exit(1);
}
process.stdout.write(`${entries.length} components, indexes identical, tests ok\n`);
