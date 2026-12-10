import { spawn } from "node:child_process";

/**
 * Runs the repo checks concurrently and reports every failure at once.
 *
 * One turbo process owns both `typecheck` and `test`, so `test`'s
 * `dependsOn: ["^typecheck"]` is deduplicated inside a single task graph and
 * two turbo processes never write the local cache at the same time.
 */
/** @type {[name: string, argv: string[]][]} */
const STAGES = [
  ["format", ["bun", "run", "format:check"]],
  ["lint", ["bun", "run", "lint"]],
  ["types+tests", ["bunx", "turbo", "run", "typecheck", "test"]],
  ["doctor", ["bun", "run", "doctor"]],
  ["i18n", ["bun", "run", "i18n:check"]],
  ["examples", ["bun", "scripts/check-examples.mjs"]],
  ["naming", ["bun", "scripts/naming-guard.mjs"]],
  ["solid", ["bun", "scripts/check-solid-port.mjs"]],
  ["angular", ["bun", "scripts/check-angular-port.mjs"]],
  ["vue", ["bun", "scripts/check-vue-port.mjs"]],
  ["ports", ["bun", "scripts/check-port-parity.mjs"]],
  ["visual", ["bun", "scripts/visual-version-guard.mjs"]],
];

const started = Date.now();
const runs = STAGES.map(([name, [command, ...args]]) => {
  const child = spawn(command, args, {
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
  });
  let rest = "";
  const write = (data) => {
    const text = rest + data.toString();
    const lines = text.split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) process.stdout.write(`[${name}] ${line}\n`);
  };
  child.stdout.on("data", write);
  child.stderr.on("data", write);
  const settled = Promise.withResolvers();
  child.on("close", (code) => {
    if (rest) process.stdout.write(`[${name}] ${rest}\n`);
    settled.resolve([name, code ?? 1]);
  });
  return settled.promise;
});

const results = await Promise.all(runs);
const failed = results.filter(([, code]) => code !== 0).map(([name]) => name);
const seconds = ((Date.now() - started) / 1000).toFixed(1);
if (failed.length) {
  console.log(`check failed: ${failed.join(", ")}`);
  process.exitCode = 1;
} else {
  console.log(`check passed in ${seconds}s`);
}
