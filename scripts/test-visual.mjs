import { spawn } from "node:child_process";

/**
 * Runs the four visual regression suites at once, reporting every failure.
 *
 * Each suite starts its own Playwright browser server; Solid, Angular and Vue only read
 * the React baselines, so the parallel runs never fight over the screenshot directory.
 * Extra arguments (`bun scripts/test-visual.mjs --testNamePattern "^accordion "`) reach
 * every suite; a suite that ends up running nothing is a failure, not a silent pass.
 */
const SUITES = ["test:visual", "test:visual:solid", "test:visual:angular", "test:visual:vue"];
const SUMMARY = /^\s*Tests\s+(\d+)\s+passed/;

const extra = process.argv.slice(2);
/** `shell: true` joins arguments verbatim, so cmd.exe would read `|`, `^` or spaces in a pattern. */
const shell = process.platform === "win32";
const argument = (value) => (shell ? `"${value.replace(/"/g, '""')}"` : value);
const started = Date.now();
const runs = SUITES.map((script) => {
  const child = spawn(
    "bun",
    [
      "run",
      "--cwd",
      "apps/gallery",
      script,
      ...(extra.length ? ["--", ...extra.map(argument)] : []),
    ],
    {
      stdio: ["ignore", "pipe", "pipe"],
      shell,
    },
  );
  let rest = "";
  let count;
  const write = (data) => {
    const text = rest + data.toString();
    const lines = text.split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const match = line.match(SUMMARY);
      if (match) count = Number(match[1]);
      process.stdout.write(`[${script}] ${line}\n`);
    }
  };
  child.stdout.on("data", write);
  child.stderr.on("data", write);
  const settled = Promise.withResolvers();
  child.on("close", (code) => {
    if (rest) {
      const match = rest.match(SUMMARY);
      if (match) count = Number(match[1]);
      process.stdout.write(`[${script}] ${rest}\n`);
    }
    settled.resolve([script, code ?? 1, count]);
  });
  return settled.promise;
});

const results = await Promise.all(runs);
const failed = results
  .filter(([, code, count]) => code !== 0 || count === undefined || count === 0)
  .map(([script, code]) => (code === 0 ? `${script} (ran 0 tests)` : script));
const seconds = ((Date.now() - started) / 1000).toFixed(1);
if (failed.length) {
  console.log(`visual tests failed: ${failed.join(", ")}`);
  process.exitCode = 1;
} else {
  console.log(`visual tests passed in ${seconds}s: React, Solid, Angular, Vue`);
}
