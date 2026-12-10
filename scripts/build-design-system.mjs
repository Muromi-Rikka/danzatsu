// Builds the design-system pages from the code: palette tokens, type, radius,
// shadows, spacing, motion, focus, layers and the site icon set.
// All copy lives in DS_EN (the English source catalog) and its hand-written
// Chinese twin under i18n/content/zh; a missing zh key fails the build.
//   bun scripts/build-design-system.mjs
import fs from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { createInstance } from "i18next";
import { parseSync } from "oxc-parser";

function formatContent() {
  const result = spawnSync(
    "bunx",
    [
      "oxfmt",
      "--write",
      "packages/site/src/content",
      "packages/site/src/i18n/content",
      "packages/site/src/i18n/locales",
    ],
    { stdio: "inherit", shell: process.platform === "win32" },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "packages/agent-ui-core/css");
const OUT = path.join(ROOT, "packages/site/src/content/design-system.json");
const OUT_ZH = path.join(ROOT, "packages/site/src/content/zh/design-system.json");
const CONTENT_OUT = path.join(ROOT, "packages/site/src/i18n/content");

const read = (file) => fs.readFile(path.join(ROOT, file), "utf8");

function cssBlock(text, marker) {
  const start = text.indexOf(marker);
  if (start === -1) return "";
  const open = text.indexOf("{", start);
  let depth = 0;
  for (let index = open; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    if (text[index] === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(open + 1, index);
    }
  }
  return "";
}

function declarations(block) {
  const map = new Map();
  for (const match of block.matchAll(/(--dz-[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    map.set(match[1], match[2].replace(/\s+/g, " ").trim());
  }
  return map;
}

async function componentCss() {
  const dirs = await fs.readdir(SRC, { withFileTypes: true });
  const texts = [];
  for (const dir of dirs) {
    if (!dir.isDirectory()) continue;
    const files = await fs.readdir(path.join(SRC, dir.name));
    for (const file of files) {
      if (file.endsWith(".css"))
        texts.push(await fs.readFile(path.join(SRC, dir.name, file), "utf8"));
    }
  }
  return texts;
}

const designSystem = await read("packages/agent-ui-core/css/design-system.css");
const LIGHT = declarations(cssBlock(designSystem, ":root {"));
const DARK = declarations(cssBlock(designSystem, ':is(.dark, [data-theme="dark"])'));

const camelOf = (name) =>
  name
    .split("-")
    .map((word, index) => (index === 0 ? word : word[0].toUpperCase() + word.slice(1)))
    .join("");

const key = (name) => ({ $k: name });
const row = (name) => key(`rows.${camelOf(name)}`);
const heading = (name) => key(`headings.${name}`);

const surfaceLight = LIGHT.get("--dz-surface") ?? "#ffffff";
const surfaceDark = DARK.get("--dz-surface") ?? "#1c1c1e";

const colorRow = (name, kind) => ({
  preview: {
    type: "chip",
    kind,
    light: LIGHT.get(`--dz-${name}`) ?? "",
    dark: DARK.get(`--dz-${name}`) ?? LIGHT.get(`--dz-${name}`) ?? "",
    surfaceLight,
    surfaceDark,
  },
  name: row(name),
  token: `--dz-${name}`,
  light: LIGHT.get(`--dz-${name}`) ?? "",
  dark: DARK.get(`--dz-${name}`) ?? LIGHT.get(`--dz-${name}`) ?? "",
});

const COLORS = [
  {
    heading: heading("text"),
    rows: ["ink", "muted", "placeholder"].map((name) => colorRow(name, "text")),
  },
  {
    heading: heading("surfaces"),
    rows: ["surface", "subtle", "overlay"].map((name) => colorRow(name, "solid")),
  },
  {
    heading: heading("borders"),
    rows: ["border", "border-strong"].map((name) => colorRow(name, "edge")),
  },
  {
    heading: heading("action"),
    rows: [colorRow("primary", "text"), colorRow("on-primary", "on"), colorRow("focus", "text")],
  },
  {
    heading: heading("status"),
    rows: [
      "danger",
      "danger-soft",
      "warning",
      "warning-soft",
      "success",
      "success-soft",
      "info",
      "info-soft",
    ].map((name) => colorRow(name, "solid")),
  },
  {
    heading: heading("palette"),
    rows: ["blue", "green", "amber", "orange", "red", "pink", "purple", "teal", "cyan"].map(
      (name) => colorRow(name, "solid"),
    ),
  },
];

const css = (await componentCss()).join("\n");

function frequencies(regex, valueOf) {
  const counts = new Map();
  for (const match of css.matchAll(regex)) {
    for (const raw of valueOf(match)) {
      if (!raw) continue;
      counts.set(raw, (counts.get(raw) ?? 0) + 1);
    }
  }
  return counts;
}

const FONT_SIZES = [
  ...frequencies(/font-size\s*:\s*([^;}]+)/g, (match) => [match[1].trim()]).keys(),
]
  .filter((value) => /^\d+(?:\.\d+)?(?:px|rem)$/.test(value))
  .toSorted((a, b) => Number.parseFloat(a) - Number.parseFloat(b))
  .slice(-5)
  .toReversed();

const SPACING = [
  ...frequencies(/(?:gap|padding|margin)(?:-[a-z]+)?\s*:\s*([^;}]+)/g, (match) =>
    [...match[1].matchAll(/(\d+(?:\.\d+)?)px/g)].map((px) => px[1]),
  ).entries(),
]
  .toSorted((a, b) => b[1] - a[1] || Number.parseFloat(a[0]) - Number.parseFloat(b[0]))
  .slice(0, 12)
  .map(([value]) => value);

function durations() {
  const counts = new Map();
  for (const match of css.matchAll(/(?:transition|animation)(?:-[a-z]+)?\s*:\s*([^;}]+)/g)) {
    for (const time of match[1].matchAll(/(\d+(?:\.\d+)?)(ms|s)\b/g)) {
      const ms = time[2] === "s" ? Number.parseFloat(time[1]) * 1000 : Number.parseFloat(time[1]);
      counts.set(ms, (counts.get(ms) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .toSorted((a, b) => b[1] - a[1] || a[0] - b[0])
    .slice(0, 10)
    .map(([ms]) => `${ms}ms`);
}

const MOTION = durations();

const LAYERS = [];
for (const file of [
  "packages/agent-ui-core/css/tokens.css",
  "packages/agent-ui-core/css/design-system.css",
  "packages/site/src/site.css",
]) {
  for (const match of (await read(file)).matchAll(/@layer\s+([a-z0-9-]+)/gi)) {
    if (!LAYERS.includes(match[1])) LAYERS.push(match[1]);
  }
}
LAYERS.push("Unlayered");

const tokensCss = await read("packages/agent-ui-core/css/tokens.css");
const focusRule = cssBlock(tokensCss, ":focus-visible {");
const focusRows = [
  {
    preview: { type: "ring" },
    name: key("rows.color"),
    token: "--dz-focus",
    light: LIGHT.get("--dz-focus") ?? "",
    dark: DARK.get("--dz-focus") ?? "",
  },
  {
    preview: { type: "ring" },
    name: key("rows.width"),
    note: key("notes.focusWidth"),
    value: (focusRule.match(/outline:\s*([^;]+);/)?.[1] ?? "").trim(),
  },
  {
    preview: { type: "ring" },
    name: key("rows.offset"),
    value: (focusRule.match(/outline-offset:\s*([^;]+);/)?.[1] ?? "").trim(),
  },
  {
    preview: { type: "ring" },
    name: key("rows.coverage"),
    note: key("notes.focusCoverage"),
    value: `${(css.match(/:focus-visible/g) ?? []).length} rules`,
  },
];

const iconsSource = await read("packages/site/src/site/icons.tsx");
const iconsAst = parseSync("icons.tsx", iconsSource);
const ICONS = iconsAst.program.body
  .map((node) => node.declaration ?? node)
  .filter((node) => node.type === "FunctionDeclaration" && node.id?.name.endsWith("Icon"))
  .map((node) => ({
    name: node.id.name,
    title: node.id.name.replace(/Icon$/, "").replace(/([a-z0-9])([A-Z])/g, "$1 $2"),
  }));

const iconKey = (name) => {
  const stripped = name.replace(/Icon$/, "");
  return stripped[0].toLowerCase() + stripped.slice(1);
};

/** Every English string the design-system pages print, keyed for the catalogs. */
const DS_EN = {
  pages: {
    overview: {
      title: "Design System",
      lead: "The tokens and primitives behind every Danzatsu component.",
    },
    colors: {
      title: "Colors",
      lead: "Semantic colors and the nine palette hues, in light and dark.",
    },
    typography: {
      title: "Typography",
      lead: "The Inter stack, its monospace pair, and the sizes components use most.",
    },
    radius: { title: "Radius", lead: "Three corner sizes for cards, controls and popovers." },
    shadows: { title: "Shadows", lead: "Card and popover elevation, drawn with a hairline edge." },
    spacing: {
      title: "Spacing",
      lead: "The pixel steps that gaps and padding actually use across the library.",
    },
    motion: { title: "Motion", lead: "One easing curve, and the durations components settle on." },
    focus: {
      title: "Focus",
      lead: "One keyboard ring: color, width, offset and how widely it is used.",
    },
    layers: { title: "Layers", lead: "The cascade layers in the order they are declared." },
    iconography: {
      title: "Iconography",
      lead: "The site's own SVG icons; each component draws its own marks.",
    },
  },
  headings: {
    text: "Text",
    surfaces: "Surfaces",
    borders: "Borders",
    action: "Action",
    status: "Status",
    palette: "Palette",
    easing: "Easing",
    durations: "Durations",
  },
  notes: {
    spacing: "Values are counted from component CSS; the most common steps come first.",
    focusWidth: "A solid outline follows the control's own corners.",
    focusCoverage: "Components that declare a keyboard ring.",
    icons: "Every icon is inline SVG and needs no icon package.",
  },
  rows: {
    ink: "Ink",
    muted: "Muted",
    placeholder: "Placeholder",
    surface: "Surface",
    subtle: "Subtle",
    overlay: "Overlay",
    border: "Border",
    borderStrong: "Border Strong",
    primary: "Primary",
    onPrimary: "On Primary",
    focus: "Focus",
    danger: "Danger",
    dangerSoft: "Danger Soft",
    warning: "Warning",
    warningSoft: "Warning Soft",
    success: "Success",
    successSoft: "Success Soft",
    info: "Info",
    infoSoft: "Info Soft",
    blue: "Blue",
    green: "Green",
    amber: "Amber",
    orange: "Orange",
    red: "Red",
    pink: "Pink",
    purple: "Purple",
    teal: "Teal",
    cyan: "Cyan",
    font: "Font",
    fontMono: "Font mono",
    radiusSm: "Radius sm",
    radius: "Radius",
    radiusLg: "Radius lg",
    shadowCard: "Shadow card",
    shadowPopover: "Shadow popover",
    ease: "Ease",
    color: "Color",
    width: "Width",
    offset: "Offset",
    coverage: "Coverage",
    unlayered: "Unlayered",
  },
  icons: Object.fromEntries(ICONS.map((icon) => [iconKey(icon.name), icon.title])),
};

const page = (pageKey, title, lead, data, counts) => ({
  key: pageKey,
  path: `/design-system/${pageKey === "overview" ? "" : pageKey}`.replace(/\/$/, ""),
  title,
  lead,
  counts,
  data,
});

const pages = [
  page("colors", key("pages.colors.title"), key("pages.colors.lead"), { sections: COLORS }, {}),
  page(
    "typography",
    key("pages.typography.title"),
    key("pages.typography.lead"),
    {
      sections: [
        {
          rows: [
            {
              preview: { type: "type", family: LIGHT.get("--dz-font") ?? "", text: "Ag" },
              name: key("rows.font"),
              token: "--dz-font",
              value: LIGHT.get("--dz-font") ?? "",
            },
            {
              preview: {
                type: "type",
                family: LIGHT.get("--dz-font-mono") ?? "",
                text: "0x",
                mono: true,
              },
              name: key("rows.fontMono"),
              token: "--dz-font-mono",
              value: LIGHT.get("--dz-font-mono") ?? "",
            },
            ...FONT_SIZES.map((size) => ({
              preview: { type: "type", text: "Ag", size },
              name: size,
              value: size,
            })),
          ],
        },
      ],
    },
    {},
  ),
  page(
    "radius",
    key("pages.radius.title"),
    key("pages.radius.lead"),
    {
      sections: [
        {
          rows: ["sm", "", "lg"].map((size) => {
            const name = `--dz-radius${size ? `-${size}` : ""}`;
            const value = LIGHT.get(name) ?? "";
            return {
              preview: { type: "corner", radius: value },
              name: key(`rows.radius${size ? size[0].toUpperCase() + size.slice(1) : ""}`),
              token: name,
              value,
            };
          }),
        },
      ],
    },
    {},
  ),
  page(
    "shadows",
    key("pages.shadows.title"),
    key("pages.shadows.lead"),
    {
      sections: [
        {
          rows: ["card", "popover"].map((kind) => {
            const name = `--dz-shadow-${kind}`;
            return {
              preview: {
                type: "lift",
                light: LIGHT.get(name) ?? "",
                dark: DARK.get(name) ?? "",
                surfaceLight,
                surfaceDark,
              },
              name: key(`rows.shadow${kind[0].toUpperCase() + kind.slice(1)}`),
              token: name,
              light: LIGHT.get(name) ?? "",
              dark: DARK.get(name) ?? "",
            };
          }),
        },
      ],
    },
    {},
  ),
  page(
    "spacing",
    key("pages.spacing.title"),
    key("pages.spacing.lead"),
    {
      sections: [
        {
          note: key("notes.spacing"),
          rows: SPACING.map((value) => ({
            preview: { type: "space", width: Number.parseFloat(value) * 1.5 },
            name: `${value}px`,
            value: `${value}px`,
          })),
        },
      ],
    },
    {},
  ),
  page(
    "motion",
    key("pages.motion.title"),
    key("pages.motion.lead"),
    {
      sections: [
        {
          heading: key("headings.easing"),
          rows: [
            {
              preview: { type: "space", width: 40 },
              name: key("rows.ease"),
              token: "--dz-ease",
              value: LIGHT.get("--dz-ease") ?? "",
            },
          ],
        },
        {
          heading: key("headings.durations"),
          rows: MOTION.map((value) => ({
            preview: { type: "space", width: 30 },
            name: value,
            value,
          })),
        },
      ],
    },
    {},
  ),
  page(
    "focus",
    key("pages.focus.title"),
    key("pages.focus.lead"),
    { sections: [{ rows: focusRows }] },
    {},
  ),
  page(
    "layers",
    key("pages.layers.title"),
    key("pages.layers.lead"),
    {
      sections: [
        {
          rows: LAYERS.map((name, index) => ({
            preview: { type: "stack", depth: LAYERS.length - index },
            name: name === "Unlayered" ? key("rows.unlayered") : name,
            value: name,
          })),
        },
      ],
    },
    {},
  ),
  page(
    "iconography",
    key("pages.iconography.title"),
    key("pages.iconography.lead"),
    {
      sections: [{ note: key("notes.icons") }],
      icons: ICONS.map((icon) => ({ name: icon.name, title: key(`icons.${iconKey(icon.name)}`) })),
    },
    {},
  ),
];

function countsOf(entry) {
  const counts = {};
  if (entry.data.sections) {
    counts.sections = entry.data.sections.length;
    counts.rows = entry.data.sections.reduce(
      (total, section) => total + (section.rows?.length ?? 0),
      0,
    );
  }
  if (entry.data.cards) counts.cards = entry.data.cards.length;
  if (entry.data.icons) counts.icons = entry.data.icons.length;
  return counts;
}

const counted = pages.map((entry) => Object.assign({}, entry, { counts: countsOf(entry) }));

const overview = page(
  "overview",
  key("pages.overview.title"),
  key("pages.overview.lead"),
  {
    cards: counted.map((entry) => ({
      key: entry.key,
      path: entry.path,
      title: entry.title,
      count: entry.counts.rows || entry.counts.icons || 0,
    })),
  },
  {},
);

overview.counts = countsOf(overview);

const model = [overview, ...counted];

function materialize(value, translate, missing) {
  if (Array.isArray(value)) return value.map((item) => materialize(item, translate, missing));
  if (value && typeof value === "object") {
    if (Object.keys(value).length === 1 && typeof value.$k === "string") {
      const text = translate(value.$k);
      if (text === value.$k) {
        missing.push(value.$k);
        return "";
      }
      return text;
    }
    const out = {};
    for (const [name, item] of Object.entries(value)) {
      out[name] = materialize(item, translate, missing);
    }
    return out;
  }
  return value;
}

await fs.mkdir(path.join(CONTENT_OUT, "en"), { recursive: true });
await fs.writeFile(
  path.join(CONTENT_OUT, "en/design-system.json"),
  `${JSON.stringify(DS_EN, null, 2)}\n`,
);

const zhData = await fs
  .readFile(path.join(CONTENT_OUT, "zh/design-system.json"), "utf8")
  .then((text) => JSON.parse(text))
  .catch(() => ({}));

const instance = createInstance();
await instance.init({
  lng: "en",
  fallbackLng: false,
  defaultNS: "design-system",
  ns: ["design-system"],
  resources: { en: { "design-system": DS_EN }, zh: { "design-system": zhData } },
  interpolation: { escapeValue: false },
  initAsync: false,
});

const translate = (locale) => {
  const missing = [];
  const pagesOut = materialize(model, (name) => instance.t(name, { lng: locale }), missing);
  return { pages: pagesOut, missing };
};

const en = translate("en");
const zh = translate("zh");

const write = (file, value) => fs.writeFile(file, `${JSON.stringify(value, null, 2)}\n`);
await write(OUT, { pages: en.pages });

if (zh.missing.length) {
  throw new Error(
    `missing zh design-system translations (${zh.missing.length}):\n${zh.missing.join("\n")}`,
  );
}

await fs.mkdir(path.dirname(OUT_ZH), { recursive: true });
await write(OUT_ZH, { pages: zh.pages });

formatContent();
console.log(`Wrote ${en.pages.length} design-system pages to ${OUT} and ${OUT_ZH}`);
