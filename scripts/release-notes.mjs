#!/usr/bin/env bun
// Builds the GitHub Release body for a tag from the package CHANGELOGs.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

const TAG_PATTERN = /^v[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?$/;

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
    packages.push({ name: manifest.name, version: manifest.version, dir });
  }
  packages.sort((a, b) => a.name.localeCompare(b.name));
  return packages;
}

async function collectChanges(dir, version) {
  let changelog;
  try {
    changelog = await readFile(join(dir, "CHANGELOG.md"), "utf8");
  } catch {
    return [];
  }
  const lines = changelog.split("\n");
  const heading = new RegExp(`^##\\s+${version.replaceAll(".", "\\.")}\\s*$`);
  const start = lines.findIndex((line) => heading.test(line));
  if (start === -1) return [];
  const changes = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ")) break;
    if (!line.startsWith("- ")) continue;
    const change = line.slice(2).trim();
    if (!change || change.startsWith("Updated dependencies")) continue;
    changes.push(change);
  }
  return changes;
}

async function main() {
  const tag = process.argv[2];
  if (!tag) fail("usage: bun scripts/release-notes.mjs <tag>");
  if (!TAG_PATTERN.test(tag)) fail(`invalid tag: ${tag}`);
  const version = tag.slice(1);

  const packages = await listPublicPackages();
  if (packages.length === 0) fail("no public packages under packages/");
  const mismatched = packages.filter((pkg) => pkg.version !== version);
  if (mismatched.length > 0) {
    const listed = mismatched.map((pkg) => `${pkg.name}@${pkg.version}`).join("\n");
    fail(`package versions do not match tag ${tag}:\n${listed}`);
  }

  const seen = new Set();
  for (const pkg of packages) {
    for (const change of await collectChanges(pkg.dir, version)) {
      seen.add(change);
    }
  }

  const lines = ["## Packages", "", "| Package | Version |", "| --- | --- |"];
  for (const pkg of packages) lines.push(`| \`${pkg.name}\` | ${pkg.version} |`);
  lines.push("", "## Changes", "");
  if (seen.size === 0) {
    lines.push(
      version === "0.1.0"
        ? "- Initial public release of the Danzatsu agent-UI packages for React, Solid, Angular and Vue."
        : "- No user-facing changes.",
    );
  } else {
    for (const change of seen) lines.push(`- ${change}`);
  }
  process.stdout.write(`${lines.join("\n")}\n`);
}

await main();
