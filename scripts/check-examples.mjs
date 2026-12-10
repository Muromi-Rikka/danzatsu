import fs from "node:fs/promises";
import path from "node:path";
import { EXAMPLES } from "../packages/site/src/examples/catalog.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const MANIFEST = path.join(ROOT, "packages/agent-ui-core/src/manifest.ts");
const REACT_DIR = path.join(ROOT, "packages/site/src/examples");
const SOLID_DIR = path.join(ROOT, "packages/agent-ui-solid/examples");
const SOLID_BLOCKS_DIR = path.join(ROOT, "packages/agent-ui-blocks-solid/examples");
const ANGULAR_DIR = path.join(ROOT, "packages/agent-ui-angular/examples");
const ANGULAR_BLOCKS_DIR = path.join(ROOT, "packages/agent-ui-blocks-angular/examples");
const VUE_DIR = path.join(ROOT, "packages/agent-ui-vue/examples");
const VUE_BLOCKS_DIR = path.join(ROOT, "packages/agent-ui-blocks-vue/examples");

const manifest = await fs.readFile(MANIFEST, "utf8");
const entries = [...manifest.matchAll(/slug: "([^"]+)",\s*layer: "(primitive|block)",/g)].map(
  (match) => ({ slug: match[1], layer: match[2] }),
);
const slugs = entries.map((entry) => entry.slug);
const LAYER = new Map(entries.map((entry) => [entry.slug, entry.layer]));

const problems = [];
const catalogSlugs = Object.keys(EXAMPLES);
let total = 0;

if (catalogSlugs.length !== slugs.length) {
  problems.push(`catalog has ${catalogSlugs.length} slugs, manifest has ${slugs.length}`);
}

for (const slug of slugs) {
  const cases = EXAMPLES[slug];
  if (!Array.isArray(cases) || cases.length < 2) {
    problems.push(`${slug}: expected at least 2 catalog entries`);
    continue;
  }
  if (cases.length !== new Set(cases.map((entry) => entry.id)).size) {
    problems.push(`${slug}: duplicate example ids`);
  }
  for (const entry of cases) {
    total += 1;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(entry.id)) {
      problems.push(`${slug}: invalid id "${entry.id}"`);
    }
  }
}

for (const slug of catalogSlugs) {
  if (!slugs.includes(slug)) problems.push(`catalog has unknown slug "${slug}"`);
}

/** Every framework keeps the same example files, only the imports and hooks differ. */
const FRAMEWORKS = [
  {
    name: "react",
    dirs: { primitive: REACT_DIR, block: REACT_DIR },
    extension: ".tsx",
    defaultExport: "export default function",
    allowed: (slug, layer) => [
      "react",
      `${layer === "block" ? "@danzatsu/agent-ui-blocks" : "@danzatsu/agent-ui"}/${slug}`,
    ],
  },
  {
    name: "solid",
    dirs: { primitive: SOLID_DIR, block: SOLID_BLOCKS_DIR },
    extension: ".tsx",
    defaultExport: "export default function",
    allowed: (slug, layer) => [
      "solid-js",
      "@solidjs/web",
      `${
        layer === "block" ? "@danzatsu/agent-ui-blocks-solid" : "@danzatsu/agent-ui-solid"
      }/${slug}`,
    ],
  },
  {
    name: "angular",
    dirs: { primitive: ANGULAR_DIR, block: ANGULAR_BLOCKS_DIR },
    extension: ".ts",
    defaultExport: /export default (class|function)/,
    allowed: (slug, layer) => [
      "@angular/core",
      "@angular/common",
      `${
        layer === "block" ? "@danzatsu/agent-ui-blocks-angular" : "@danzatsu/agent-ui-angular"
      }/${slug}`,
    ],
    allowPrefixes: ["@danzatsu/agent-ui-angular/", "@danzatsu/agent-ui-blocks-angular/"],
  },
  {
    name: "vue",
    dirs: { primitive: VUE_DIR, block: VUE_BLOCKS_DIR },
    extension: ".ts",
    defaultExport: "export default",
    allowed: (slug, layer) => [
      "vue",
      `${layer === "block" ? "@danzatsu/agent-ui-blocks-vue" : "@danzatsu/agent-ui-vue"}/${slug}`,
    ],
    allowPrefixes: ["@danzatsu/agent-ui-vue/", "@danzatsu/agent-ui-blocks-vue/"],
  },
];

for (const framework of FRAMEWORKS) {
  const referenced = new Map(
    [...new Set(Object.values(framework.dirs))].map((dir) => [dir, new Set()]),
  );
  for (const slug of slugs) {
    const layer = LAYER.get(slug) ?? "block";
    const dir = framework.dirs[layer];
    const seen = referenced.get(dir);
    for (const entry of EXAMPLES[slug] ?? []) {
      const relative = path.join(slug, `${entry.id}${framework.extension}`);
      const file = path.join(dir, relative);
      seen.add(relative);
      let text;
      try {
        text = await fs.readFile(file, "utf8");
      } catch {
        problems.push(
          `missing ${framework.name} example file ${slug}/${entry.id}${framework.extension}`,
        );
        continue;
      }
      if (text.trim().length === 0) {
        problems.push(
          `empty ${framework.name} example file ${slug}/${entry.id}${framework.extension}`,
        );
        continue;
      }
      if (
        framework.defaultExport instanceof RegExp
          ? !framework.defaultExport.test(text)
          : !text.includes(framework.defaultExport)
      ) {
        problems.push(`${slug}/${entry.id}${framework.extension}: no default export`);
      }
      const allowed = framework.allowed(slug, layer);
      for (const [, specifier] of text.matchAll(/^import\s.*?from\s+"([^"]+)"/gm)) {
        if (
          !allowed.includes(specifier) &&
          !framework.allowPrefixes?.some((prefix) => specifier.startsWith(prefix))
        ) {
          problems.push(
            `${slug}/${entry.id}${framework.extension}: disallowed import "${specifier}"`,
          );
        }
      }
      for (const banned of ["location.search", "?bare=", "./pages/", "content/"]) {
        if (text.includes(banned)) {
          problems.push(`${slug}/${entry.id}${framework.extension}: contains "${banned}"`);
        }
      }
    }
  }

  for (const [dir, seen] of referenced) {
    for (const child of await fs.readdir(dir, { withFileTypes: true })) {
      if (!child.isDirectory()) continue;
      for (const file of await fs.readdir(path.join(dir, child.name), {
        withFileTypes: true,
      })) {
        if (!file.isFile() || !file.name.endsWith(framework.extension)) continue;
        const relative = path.join(child.name, file.name);
        if (!seen.has(relative)) {
          problems.push(`orphan ${framework.name} example file ${relative}`);
        }
      }
    }
  }
}

if (problems.length > 0) {
  console.error(problems.slice(0, 20).join("\n"));
  if (problems.length > 20) console.error(`... and ${problems.length - 20} more`);
  process.exit(1);
}

console.log(`${slugs.length} components, ${total} examples, react+solid+angular+vue files ok`);
