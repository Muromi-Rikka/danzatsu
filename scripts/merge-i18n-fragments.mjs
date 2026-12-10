// Merges per-batch i18n fragments into the gallery catalogs. Delete after use.
import fs from "node:fs/promises";
import path from "node:path";
import { AGENT_COMPONENTS } from "../packages/agent-ui-core/src/manifest.ts";

const ROOT = path.resolve(import.meta.dirname, "..");
const FRAGMENTS = path.join(ROOT, ".tmp-i18n");
const CONTENT = path.join(ROOT, "packages/site/src/i18n/content");
const LOCALES = path.join(ROOT, "packages/site/src/i18n/locales");

const ROOT_PROPS = new Map(
  AGENT_COMPONENTS.map((entry) => [entry.slug, `${entry.exportName}Props`]),
);

const names = (await fs.readdir(FRAGMENTS).catch(() => [])).filter((name) =>
  name.endsWith(".json"),
);
const slugs = new Set(names.map((name) => name.replace(/\.(usage|props)\.(en|zh)\.json$/, "")));

const readJson = async (file) => JSON.parse(await fs.readFile(path.join(CONTENT, file), "utf8"));
const readLocale = async (file) => JSON.parse(await fs.readFile(path.join(LOCALES, file), "utf8"));
const writeJson = (file, value) =>
  fs.writeFile(path.join(CONTENT, file), `${JSON.stringify(value, null, 2)}\n`);
const writeLocale = (file, value) =>
  fs.writeFile(path.join(LOCALES, file), `${JSON.stringify(value, null, 2)}\n`);

const enUsage = await readJson("en/usage.json");
const zhUsage = await readJson("zh/usage.json");
const zhProps = await readJson("zh/props.json");
const zhExamples = await readLocale("zh/examples.json");

for (const slug of slugs) {
  const en = await fs
    .readFile(path.join(FRAGMENTS, `${slug}.usage.en.json`), "utf8")
    .then(JSON.parse);
  const zh = await fs
    .readFile(path.join(FRAGMENTS, `${slug}.usage.zh.json`), "utf8")
    .then(JSON.parse);
  const props = await fs
    .readFile(path.join(FRAGMENTS, `${slug}.props.zh.json`), "utf8")
    .then(JSON.parse);
  enUsage[slug] = en;
  zhUsage[slug] = zh;
  const rootInterface = ROOT_PROPS.get(slug);
  for (const [name, text] of Object.entries(props)) {
    let key = name;
    if (key.startsWith(`${slug}.`)) key = key.slice(slug.length + 1);
    if (rootInterface && key.startsWith(`${rootInterface}.`)) {
      key = key.slice(rootInterface.length + 1);
    }
    zhProps[`${slug}.${key}`] = text;
  }
  zhExamples[slug] = { default: "默认用法", states: "变体与尺寸" };
}

// Drop root-interface keys written with the interface prefix by earlier merges.
for (const slug of slugs) {
  const rootInterface = ROOT_PROPS.get(slug);
  if (!rootInterface) continue;
  for (const key of Object.keys(zhProps)) {
    if (key.startsWith(`${slug}.${rootInterface}.`) || key.startsWith(`${slug}.${slug}.`)) {
      delete zhProps[key];
    }
  }
}

await writeJson("en/usage.json", enUsage);
await writeJson("zh/usage.json", zhUsage);
await writeJson("zh/props.json", zhProps);
await writeLocale("zh/examples.json", zhExamples);
process.stdout.write(`merged ${slugs.size} slugs\n`);
