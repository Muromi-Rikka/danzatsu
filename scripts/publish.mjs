#!/usr/bin/env bun
// Publishes the workspace packages from Bun-packed tarballs.
// Bun rewrites `workspace:*` dependencies on pack; npm never does.
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";

const dryRun = process.argv.includes("--dry-run");
const registry = "https://registry.npmjs.org";
const provenance = process.env.GITHUB_ACTIONS === "true";

function fail(message) {
  console.error(message);
  process.exit(1);
}

async function listPublicPackages() {
  const entries = await readdir("packages", { withFileTypes: true });
  const packages = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = join("packages", entry.name);
    let manifest;
    try {
      manifest = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
    } catch {
      continue;
    }
    if (manifest.private === true) continue;
    packages.push({
      name: manifest.name,
      version: manifest.version,
      dir,
      dependencies: manifest.dependencies ?? {},
    });
  }
  packages.sort((a, b) => a.name.localeCompare(b.name));
  return packages;
}

function orderByDependencies(packages) {
  const byName = new Map(packages.map((pkg) => [pkg.name, pkg]));
  const ordered = [];
  const visiting = new Set();
  const done = new Set();
  const visit = (pkg) => {
    if (done.has(pkg.name)) return;
    if (visiting.has(pkg.name)) fail(`dependency cycle at ${pkg.name}`);
    visiting.add(pkg.name);
    for (const dependency of Object.keys(pkg.dependencies)) {
      const internal = byName.get(dependency);
      if (internal) visit(internal);
    }
    visiting.delete(pkg.name);
    done.add(pkg.name);
    ordered.push(pkg);
  };
  for (const pkg of packages) visit(pkg);
  return ordered;
}

async function published(name, version) {
  const url = `${registry}/${name.replace("/", "%2f")}`;
  const response = await fetch(url, { headers: { accept: "application/json" } });
  if (response.status === 404) return false;
  if (!response.ok) fail(`${url} responded ${response.status}`);
  const packument = await response.json();
  return Object.hasOwn(packument.versions ?? {}, version);
}

function run(command, args, options) {
  const result = spawnSync(command, args, { stdio: "inherit", ...options });
  if (result.status !== 0) {
    fail(`${command} ${args.join(" ")} exited ${result.status}`);
  }
}

async function publishPackage(pkg, tarballDir) {
  const packArgs = ["pm", "pack", "--quiet", "--destination", tarballDir];
  const pack = spawnSync("bun", packArgs, { cwd: pkg.dir, encoding: "utf8" });
  if (pack.status !== 0) fail(`bun pm pack failed for ${pkg.name}: ${pack.stderr}`);
  const tarball = pack.stdout.trim().split("\n").pop();
  if (!tarball) fail(`bun pm pack printed no tarball for ${pkg.name}`);

  const publishArgs = ["publish", tarball, "--access", "public"];
  if (provenance) publishArgs.push("--provenance");
  run("npm", publishArgs);
  await rm(tarball, { force: true });
}

async function main() {
  const packages = orderByDependencies(await listPublicPackages());
  if (packages.length === 0) fail("no public packages under packages/");

  const pending = [];
  for (const pkg of packages) {
    if (await published(pkg.name, pkg.version)) {
      console.log(`skip ${pkg.name}@${pkg.version} (already published)`);
      continue;
    }
    pending.push(pkg);
  }

  if (dryRun) {
    for (const pkg of pending) console.log(`would publish ${pkg.name}@${pkg.version}`);
    return;
  }
  if (pending.length === 0) {
    console.log("nothing to publish");
    return;
  }

  const tarballDir = await mkdtemp(join(tmpdir(), "danzatsu-pack-"));
  try {
    for (const pkg of pending) {
      console.log(`publish ${pkg.name}@${pkg.version}`);
      await publishPackage(pkg, tarballDir);
    }
  } finally {
    await rm(tarballDir, { force: true, recursive: true });
  }
}

await main();
