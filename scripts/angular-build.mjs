import { spawnSync } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Builds one Angular package with ngc, then adds `.js` to the extensionless
 * relative imports the compiler emits. Node and every bundler expect explicit
 * extensions when the package ships as ESM with `type: module`.
 */
const root = process.argv[2];
if (!root) throw new Error("usage: angular-build.mjs <package-dir>");

const result = spawnSync("bunx", ["ngc", "-p", "tsconfig.build.json"], {
  cwd: root,
  stdio: "inherit",
  shell: process.platform === "win32",
});
if (result.status !== 0) process.exit(result.status ?? 1);

const dist = path.join(root, "dist");

async function walk(dir, out = []) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) await walk(file, out);
    else if (/\.(js|d\.ts)$/.test(entry.name)) out.push(file);
  }
  return out;
}

const RELATIVE = /(from\s+")(\.\/[^"]+?)(")/g;
const SIDE_EFFECT = /(import\s+")(\.\/[^"]+?)(")/g;

const fixRelative = (match, start, id, end) => {
  if (/\.(js|json|css)$/.test(id)) return match;
  return `${start}${id}.js${end}`;
};

for (const file of await walk(dist)) {
  const text = (await fs.readFile(file, "utf8"))
    .replace(RELATIVE, fixRelative)
    .replace(SIDE_EFFECT, fixRelative);
  await fs.writeFile(file, text);
}

console.log(`built ${root}`);
