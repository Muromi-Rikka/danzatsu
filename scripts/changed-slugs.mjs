// Maps a changed-file list to the slugs whose rendered output it can move.
//   bun scripts/changed-slugs.mjs [ref]    prints ALL, NONE, or one slug per line
// Any file that could move every slug (shared CSS, gallery/website sources, unknown paths)
// maps to "all" (null here) so callers fall back to the full run instead of under-verifying.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const MANIFEST = new URL("../packages/agent-ui-core/src/manifest.ts", import.meta.url);

/** Every slug the gallery renders, in manifest order. */
export function manifestSlugs() {
  const text = readFileSync(MANIFEST, "utf8");
  return [...text.matchAll(/slug: "([^"]+)",/g)].map((match) => match[1]);
}

/** `<prefix>/<slug>/…` directories, one per framework source tree and per example tree. */
const SLUG_DIRS = [
  "packages/agent-ui/src/",
  "packages/agent-ui-blocks/src/",
  "packages/agent-ui-solid/src/",
  "packages/agent-ui-blocks-solid/src/",
  "packages/agent-ui-angular/src/",
  "packages/agent-ui-blocks-angular/src/",
  "packages/agent-ui-vue/src/",
  "packages/agent-ui-blocks-vue/src/",
  "packages/agent-ui-core/css/",
  "packages/site/src/examples/",
  "packages/agent-ui-solid/examples/",
  "packages/agent-ui-blocks-solid/examples/",
  "packages/agent-ui-vue/examples/",
  "packages/agent-ui-blocks-vue/examples/",
];

/** `<prefix>/<slug>.ts` page scripts. */
const PAGE_SCRIPTS = [
  "packages/agent-ui-angular/pages/",
  "packages/agent-ui-blocks-angular/pages/",
];

/** Already deployed products of the visual suite; neither ships a slug's rendering. */
const IGNORED = ["apps/gallery/test/", "apps/gallery/visual/"];

/**
 * One file to "ignore" (no rendering) or to a slug, or null when it can move every slug.
 * Unknown directories count as null, so a new surface never silently narrows the gate.
 */
function resolve(file, known) {
  if (!file.startsWith("packages/") && !file.startsWith("apps/")) return "ignore";
  if (IGNORED.some((prefix) => file.startsWith(prefix))) return "ignore";
  for (const prefix of SLUG_DIRS) {
    if (!file.startsWith(prefix)) continue;
    const slug = file.slice(prefix.length).split("/")[0];
    return known.has(slug) ? slug : null;
  }
  for (const prefix of PAGE_SCRIPTS) {
    if (!file.startsWith(prefix)) continue;
    const slug = file.slice(prefix.length).replace(/\.(ts|tsx)$/, "");
    if (slug.includes("/")) return null;
    return known.has(slug) ? slug : null;
  }
  return null;
}

/** Slugs touched by `files`; null means all of them, `[]` means none. */
export function slugsFor(files) {
  const known = new Set(manifestSlugs());
  const found = new Set();
  for (const raw of files) {
    const file = raw.trim().replace(/\\/g, "/");
    if (!file) continue;
    const hit = resolve(file, known);
    if (hit === "ignore") continue;
    if (hit === null) return null;
    found.add(hit);
  }
  return [...found];
}

/** Slugs since `ref`, including untracked files; null when git cannot answer. */
export function changedSlugs(ref = "HEAD") {
  try {
    const tracked = execFileSync("git", ["diff", "--name-only", "--diff-filter=ACMRT", ref], {
      encoding: "utf8",
    });
    const untracked = execFileSync("git", ["ls-files", "--others", "--exclude-standard"], {
      encoding: "utf8",
    });
    const files = [...tracked.split("\n"), ...untracked.split("\n")].filter(Boolean);
    return slugsFor(files);
  } catch {
    return null;
  }
}

if (import.meta.main) {
  const result = changedSlugs(process.argv[2] ?? "HEAD");
  if (result === null) {
    console.log("ALL");
  } else if (result.length === 0) {
    console.log("NONE");
  } else {
    const order = manifestSlugs();
    const sorted = result.toSorted((a, b) => order.indexOf(a) - order.indexOf(b));
    console.log(sorted.join("\n"));
  }
}
