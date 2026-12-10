import { spawnSync } from "node:child_process";

/**
 * Runs the visual harness in the Linux pixel container.
 *
 *   bun run visual:container                 # full run (pixel compare)
 *   bun run visual:container -- --grep @button
 *   bun run visual:container -- --ignore-snapshots
 *   bun run visual:container -- --project=react --update-snapshots
 *
 * The working tree is copied into the container instead of bind-mounting it: Docker on
 * Windows resolves a nested volume at `/work/node_modules` badly, and `bun install` would
 * then prune the host's `node_modules` through the bind mount. Copy-in keeps the Linux
 * dependency tree, the turbo cache and the build fully inside the container. `/src` is only
 * read (a `tar` stream) and written back for the screenshots and the report.
 *
 * `VISUAL_SKIP_BUILD=1` reuses the build from the previous run.
 */
const forwarded = process.argv
  .slice(2)
  .map((arg) => `'${arg.replaceAll("'", "'\\''")}'`)
  .join(" ");

const steps = [
  "set -u",
  "find /work -mindepth 1 -maxdepth 1 ! -name node_modules ! -name .turbo -exec rm -rf {} +",
  "cd /src && tar -cf - --exclude=node_modules --exclude=.git --exclude=dist --exclude=.astro --exclude=.turbo --exclude=.reference --exclude=.playwright-mcp . | tar -xf - -C /work",
  "cd /work",
  "bun install --frozen-lockfile",
];
if (process.env.VISUAL_SKIP_BUILD !== "1") steps.push("bun run visual:build");
steps.push(
  `bunx playwright test --config apps/gallery/visual/playwright.config.ts${forwarded ? ` ${forwarded}` : ""}`,
);
steps.push(
  "status=$?",
  "mkdir -p /src/apps/gallery/visual",
  "cp -a /work/apps/gallery/visual/__screenshots__ /src/apps/gallery/visual/ 2>/dev/null || true",
  "cp -a /work/apps/gallery/visual/.results /src/apps/gallery/visual/ 2>/dev/null || true",
  "exit $status",
);

const compose = ["compose", "--profile", "visual"];
const run = (args) => {
  const result = spawnSync("docker", args, { stdio: "inherit" });
  if (result.error) {
    console.error(`docker failed: ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
};

run([...compose, "build", "visual"]);
run([...compose, "run", "--rm", "visual", "bash", "-lc", steps.join("\n")]);
