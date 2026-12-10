import { spawn } from "node:child_process";
import { changedSlugs } from "./changed-slugs.mjs";

/**
 * Proves the running containers. Deploy only ships; this is the separate proof step.
 *
 *   bun run deploy && bun run verify
 *   bun run verify -- --changed[=<ref>]   only the slugs a git diff can move
 *
 * Runs the visual suite, the capture gate in every framework against both services, and the
 * two route smokes. The visual suites and the eight gate jobs start together: eight jobs with
 * one worker each (eight pages) is the measured all-green shape — sixteen pages were flaky.
 */
const GALLERY_BASE =
  process.env.GALLERY_URL ?? `http://127.0.0.1:${process.env.GALLERY_PORT ?? "47080"}`;
const WEBSITE_BASE =
  process.env.WEBSITE_URL ?? `http://127.0.0.1:${process.env.WEBSITE_PORT ?? "47081"}`;
const FRAMEWORKS = (process.env.VERIFY_FRAMEWORKS ?? "react,solid,angular,vue").split(",");
const SKIP_VISUAL = process.env.VERIFY_SKIP_VISUAL === "1";

/** `--changed[=<ref>]`: null means "every slug" (no flag, shared surface or unknown path). */
const changedArg = process.argv
  .slice(2)
  .find((arg) => arg === "--changed" || arg.startsWith("--changed="));
const changedRef = changedArg?.includes("=") ? changedArg.slice("--changed=".length) : "HEAD";
const incremental = changedArg !== undefined;
const slugs = incremental ? changedSlugs(changedRef) : null;

/** `shell: true` joins arguments verbatim, so cmd.exe would read `|`, `^` or spaces in a pattern. */
const shell = process.platform === "win32";
const argument = (value) => (shell ? `"${value.replace(/"/g, '""')}"` : value);

function start(command, args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      env: { ...process.env, ...env },
      shell,
    });
    child.on("close", (code) => resolve(code ?? 1));
  });
}

async function reachable(base) {
  try {
    return (await fetch(`${base}/`, { signal: AbortSignal.timeout(3000) })).ok;
  } catch {
    return false;
  }
}

const unreachable = [];
if (!(await reachable(GALLERY_BASE))) unreachable.push(`gallery ${GALLERY_BASE}`);
if (!(await reachable(WEBSITE_BASE))) unreachable.push(`website ${WEBSITE_BASE}`);
if (unreachable.length) {
  console.error(`${unreachable.join(", ")} not answering — run \`bun run deploy\` first`);
  process.exit(1);
}

if (incremental) {
  console.log(
    slugs === null ? `incremental: all slugs` : `incremental: ${slugs.length} changed slugs`,
  );
}

const escaped = slugs?.map((slug) => slug.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const pattern = escaped?.length ? `^(${escaped.join("|")}) ` : null;
const visualArgs = incremental && slugs?.length ? ["--testNamePattern", argument(pattern)] : [];

const totalStart = performance.now();
const failures = [];
const seconds = (ms) => Math.round(ms / 1000);

async function runVisual() {
  if (SKIP_VISUAL) {
    console.log(`visual suite skipped (VERIFY_SKIP_VISUAL=1)`);
    return 0;
  }
  const at = performance.now();
  const code = await start("bun", ["scripts/test-visual.mjs", ...visualArgs]);
  if (code !== 0) failures.push("visual suite");
  else console.log(`visual tests passed (${seconds(performance.now() - at)}s)`);
  return performance.now() - at;
}

async function runGate(label, base, framework) {
  const at = performance.now();
  const code = await start("bun", ["scripts/compare.mjs", ...(slugs ?? [])], {
    GALLERY_URL: base,
    GALLERY_FRAMEWORK: framework,
    GATE_WORKERS: process.env.VERIFY_GATE_WORKERS ?? "1",
  });
  if (code !== 0) failures.push(`gate ${label}/${framework}`);
  else console.log(`capture gate ok: ${label}/${framework} (${seconds(performance.now() - at)}s)`);
}

const gateSkipped = slugs?.length === 0;
const gateJobs = gateSkipped
  ? []
  : [
      [GALLERY_BASE, "gallery"],
      [WEBSITE_BASE, "website"],
    ].flatMap(([base, label]) => FRAMEWORKS.map((framework) => runGate(label, base, framework)));

/** Each phase times itself, so a fast gate is not reported as the slower visual suite. */
async function runGatePhase() {
  if (gateSkipped) {
    console.log(`capture gate skipped: no changed slugs`);
    return 0;
  }
  const at = performance.now();
  await Promise.all(gateJobs);
  return performance.now() - at;
}

const [gateElapsed, visualElapsed] = await Promise.all([runGatePhase(), runVisual()]);

const smokeStart = performance.now();
const [gallerySmoke, websiteSmoke] = await Promise.all([
  start("bun", ["scripts/smoke-gallery.mjs"], { GALLERY_URL: GALLERY_BASE }),
  start("bun", ["run", "smoke:website"], { WEBSITE_URL: WEBSITE_BASE }),
]);
if (gallerySmoke !== 0) failures.push("smoke gallery");
if (websiteSmoke !== 0) failures.push("smoke website");

console.log(
  gateSkipped
    ? `capture gate: skipped (no changed slugs)`
    : `capture gate: ${seconds(gateElapsed)}s`,
);
console.log(SKIP_VISUAL ? `visual: skipped` : `visual: ${seconds(visualElapsed)}s`);
console.log(`smokes: ${seconds(performance.now() - smokeStart)}s`);
console.log(`total: ${seconds(performance.now() - totalStart)}s`);

if (failures.length) {
  console.error(`verify failed: ${failures.join(", ")}`);
  process.exit(1);
}
console.log(`verified: ${GALLERY_BASE} and ${WEBSITE_BASE}`);
