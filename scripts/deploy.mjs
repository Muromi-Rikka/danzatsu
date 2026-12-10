import { spawn } from "node:child_process";

/**
 * Ships the current working tree to both compose services. Nothing else.
 *
 * Deploy builds the shared image once for `gallery` and `website`, restarts both services
 * and waits for them to answer; it runs no test. `bun run verify` holds the proof (visual
 * suite, capture gate, both route smokes) against the running containers, and `bun run
 * check` holds the static and unit checks.
 */
const GALLERY_BASE =
  process.env.GALLERY_URL ?? `http://127.0.0.1:${process.env.GALLERY_PORT ?? "47080"}`;
const WEBSITE_BASE =
  process.env.WEBSITE_URL ?? `http://127.0.0.1:${process.env.WEBSITE_PORT ?? "47081"}`;

function start(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    child.on("close", (code) => resolve(code ?? 1));
  });
}

async function run(command, args) {
  const code = await start(command, args);
  if (code !== 0) process.exit(code);
}

async function waitFor(base, label) {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${base}/`, { signal: AbortSignal.timeout(3000) });
      if (response.ok) return;
    } catch {
      // The container restarts a few times while the image is swapped; keep waiting.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  console.error(`${label} did not answer on ${base} within 180s`);
  process.exit(1);
}

await run("docker", ["compose", "up", "-d", "--build"]);
await Promise.all([waitFor(GALLERY_BASE, "gallery"), waitFor(WEBSITE_BASE, "website")]);
console.log(`gallery is up on ${GALLERY_BASE}`);
console.log(`website is up on ${WEBSITE_BASE}`);
console.log(`deployed: ${GALLERY_BASE} and ${WEBSITE_BASE}`);
