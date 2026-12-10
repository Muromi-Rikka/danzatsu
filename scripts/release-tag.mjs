#!/usr/bin/env bun
// Creates and pushes the repository tag when a version commit lands on master.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const BASE_PACKAGE = "packages/agent-ui/package.json";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function git(args, options = {}) {
  return spawnSync("git", args, { encoding: "utf8", ...options });
}

function redact(value, token) {
  return value.split(token).join("***");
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
    packages.push({ name: manifest.name, version: manifest.version, dir });
  }
  packages.sort((a, b) => a.name.localeCompare(b.name));
  return packages;
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");

  const packages = await listPublicPackages();
  if (packages.length === 0) fail("no public packages under packages/");
  const version = packages[0].version;
  if (!version) fail(`missing version in ${packages[0].name}`);
  const mismatched = packages.filter((pkg) => pkg.version !== version);
  if (mismatched.length > 0) {
    const listed = mismatched.map((pkg) => `${pkg.name}@${pkg.version}`).join("\n");
    fail(`package versions are not locked:\n${listed}`);
  }

  const parent = git(["show", `HEAD^:${BASE_PACKAGE}`]);
  if (parent.status !== 0) {
    console.log("no parent version; skip tag");
    return;
  }
  let parentVersion;
  try {
    parentVersion = JSON.parse(parent.stdout).version;
  } catch {
    fail(`cannot parse HEAD^:${BASE_PACKAGE}`);
  }
  if (parentVersion === version) {
    console.log("version unchanged; skip tag");
    return;
  }

  const tag = `v${version}`;
  const remote = git(["ls-remote", "--tags", "origin", `refs/tags/${tag}`]);
  if (remote.status !== 0) fail(`git ls-remote failed: ${remote.stderr.trim()}`);
  if (remote.stdout.trim()) {
    console.log("tag exists; skip");
    return;
  }

  const token = process.env.GH_TOKEN;
  const repository = process.env.GITHUB_REPOSITORY;
  if (!token) fail("GH_TOKEN is required");
  if (!repository) fail("GITHUB_REPOSITORY is required");

  if (dryRun) {
    console.log(`would tag ${tag}`);
    return;
  }

  const created = git(["tag", tag]);
  if (created.status !== 0) fail(`git tag failed: ${created.stderr.trim()}`);

  const pushed = git([
    "push",
    `https://x-access-token:${token}@github.com/${repository}.git`,
    `refs/tags/${tag}`,
  ]);
  if (pushed.status !== 0) {
    const output = `${pushed.stdout}${pushed.stderr}`.trim();
    fail(`git push ${tag} failed: ${redact(output, token)}`);
  }
  console.log(`pushed ${tag}`);
}

await main();
