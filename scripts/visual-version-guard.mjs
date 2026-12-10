import { existsSync, readdirSync, readFileSync } from "node:fs";

/**
 * Pins the pixel environment to one Playwright version.
 *
 * Baselines are only comparable when the runner, the browser and the image agree, so the
 * installed `@playwright/test`, the installed `playwright`, the visual image tag (in the
 * Dockerfile, the compose profile and any workflow) must all be the same number.
 *
 *   bun scripts/visual-version-guard.mjs
 */
const VERSION = /^[0-9]+\.[0-9]+\.[0-9]+$/;

const problems = [];
const fail = (message) => problems.push(message);

const packageVersion = (name) => {
  const file = `node_modules/${name}/package.json`;
  if (!existsSync(file)) {
    fail(`${name} is not installed`);
    return null;
  }
  const version = JSON.parse(readFileSync(file, "utf8")).version;
  if (!VERSION.test(version)) fail(`${name} has an unexpected version "${version}"`);
  return version;
};

const matchVersion = (file, pattern, label) => {
  if (!existsSync(file)) {
    fail(`${file} is missing`);
    return null;
  }
  const match = pattern.exec(readFileSync(file, "utf8"));
  if (!match?.[1]) {
    fail(`${file}: cannot find ${label}`);
    return null;
  }
  return match[1];
};

const expected = packageVersion("@playwright/test");
const runner = packageVersion("playwright");

const dockerfile = matchVersion(
  "docker/Dockerfile.visual",
  /ARG PLAYWRIGHT_VERSION=([0-9.]+)/,
  "ARG PLAYWRIGHT_VERSION",
);
const compose = matchVersion(
  "docker-compose.yml",
  /PLAYWRIGHT_VERSION: "([0-9.]+)"/,
  "image version",
);

const workflowTags = [];
const workflowDir = ".github/workflows";
if (existsSync(workflowDir)) {
  for (const file of readdirSync(workflowDir)) {
    if (!/^visual.*\.yml$/.test(file)) continue;
    const path = `${workflowDir}/${file}`;
    const tags = [...readFileSync(path, "utf8").matchAll(/playwright:v([0-9.]+)-/g)].map(
      (match) => match[1],
    );
    if (tags.length === 0) fail(`${path}: no mcr.microsoft.com/playwright image tag`);
    for (const tag of tags) workflowTags.push([path, tag]);
  }
}

const seen = [
  ["@playwright/test", expected],
  ["playwright", runner],
  ["docker/Dockerfile.visual", dockerfile],
  ["docker-compose.yml", compose],
  ...workflowTags,
].filter(([, version]) => version !== null);

for (const [label, version] of seen) {
  if (version !== expected) fail(`${label} pins ${version}, expected ${expected}`);
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`visual versions agree on ${expected}`);
