import {
  closeSync,
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EXAMPLES } from "../../../packages/site/src/examples/catalog.ts";
import { AGENT_COMPONENTS } from "../../../packages/agent-ui-core/src/manifest.ts";

const APP_DIR = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const REPO = path.dirname(path.dirname(APP_DIR));
const OUT = path.join(APP_DIR, "src/astro/generated");

const titles = Object.fromEntries(AGENT_COMPONENTS.map((entry) => [entry.slug, entry.title]));

const readJson = (file) => JSON.parse(readFileSync(path.join(REPO, file), "utf8"));
const docs = {
  en: readJson("packages/site/src/i18n/locales/en/docs.json"),
  zh: readJson("packages/site/src/i18n/locales/zh/docs.json"),
};
const examplesText = {
  en: readJson("packages/site/src/i18n/locales/en/examples.json"),
  zh: readJson("packages/site/src/i18n/locales/zh/examples.json"),
};

const has = (file) => existsSync(path.join(REPO, file));
const page = {
  react: (slug) => `packages/site/src/pages/${slug}.tsx`,
  solid: (slug) => {
    const blocks = `packages/agent-ui-blocks-solid/pages/${slug}.tsx`;
    const base = `packages/agent-ui-solid/pages/${slug}.tsx`;
    return has(blocks) ? blocks : has(base) ? base : null;
  },
  angular: (slug) => {
    const blocks = `packages/agent-ui-blocks-angular/pages/${slug}.ts`;
    const base = `packages/agent-ui-angular/pages/${slug}.ts`;
    return has(blocks) ? blocks : has(base) ? base : null;
  },
  vue: (slug) => {
    const blocks = `packages/agent-ui-blocks-vue/pages/${slug}.ts`;
    const base = `packages/agent-ui-vue/pages/${slug}.ts`;
    return has(blocks) ? blocks : has(base) ? base : null;
  },
};
const example = {
  react: (slug, id) => `packages/site/src/examples/${slug}/${id}.tsx`,
  solid: (slug, id) => {
    const blocks = `packages/agent-ui-blocks-solid/examples/${slug}/${id}.tsx`;
    const base = `packages/agent-ui-solid/examples/${slug}/${id}.tsx`;
    return has(blocks) ? blocks : has(base) ? base : null;
  },
  angular: (slug, id) => {
    const blocks = `packages/agent-ui-blocks-angular/examples/${slug}/${id}.ts`;
    const base = `packages/agent-ui-angular/examples/${slug}/${id}.ts`;
    return has(blocks) ? blocks : has(base) ? base : null;
  },
  vue: (slug, id) => {
    const blocks = `packages/agent-ui-blocks-vue/examples/${slug}/${id}.ts`;
    const base = `packages/agent-ui-vue/examples/${slug}/${id}.ts`;
    return has(blocks) ? blocks : has(base) ? base : null;
  },
};

/** Relative import from `src/astro/generated/en/<slug>.astro`. */
const rel = (file) =>
  path
    .relative(path.join(APP_DIR, "src/astro/generated/en"), path.join(REPO, file))
    .replaceAll("\\", "/")
    .replace(/\.(tsx|ts)$/, "");

const angularWrapper = (slug, name, source) => {
  const file = path.join(OUT, "angular", slug, `${name}.ts`);
  const target = path
    .relative(path.dirname(file), path.join(REPO, source))
    .replaceAll("\\", "/")
    .replace(/\.(tsx|ts)$/, "");
  write(
    file,
    `import * as angularCompiler from "@angular/compiler";\n\nexport { default } from ${JSON.stringify(target)};\n\nexport const compiler = angularCompiler;\n`,
  );
  return `../angular/${slug}/${name}`;
};

const attr = (value) => `{${JSON.stringify(value)}}`;
const cap = (value) => value[0].toUpperCase() + value.slice(1);

const pane = (framework, href, openLabel, identifier, directive) =>
  `  <ComparePane framework="${framework}" href=${attr(href)} openLabel=${attr(
    openLabel,
  )}><${identifier} ${directive} /></ComparePane>`;

function rows(locale, slug) {
  const pageRow = docs[locale].preview ?? "Preview";
  const openLabel = docs[locale].openFullSize ?? "Open full size";
  const cases = EXAMPLES[slug];
  if (!cases?.length) throw new Error(`No examples for ${slug}`);

  const imports = [
    `import CompareRow from "../../CompareRow.astro";`,
    `import ComparePane from "../../ComparePane.astro";`,
  ];
  const body = [];

  for (const framework of ["react", "solid", "angular", "vue"]) {
    const source = page[framework](slug);
    if (!source) throw new Error(`Missing ${framework} page demo for ${slug}`);
    const specifier = framework === "angular" ? angularWrapper(slug, "page", source) : rel(source);
    imports.push(`import ${cap(framework)}Page from ${JSON.stringify(specifier)};`);
  }

  body.push(`<CompareRow title=${attr(pageRow)}>`);
  body.push(
    pane("react", `/?bare=1&c=${slug}&fw=react`, openLabel, "ReactPage", 'client:only="react"'),
  );
  body.push(
    pane("solid", `/?bare=1&c=${slug}&fw=solid`, openLabel, "SolidPage", 'client:only="solid"'),
  );
  body.push(
    pane(
      "angular",
      `/?bare=1&c=${slug}&fw=angular`,
      openLabel,
      "AngularPage",
      'client:only="@analogjs/astro-angular"',
    ),
  );
  body.push(pane("vue", `/?bare=1&c=${slug}&fw=vue`, openLabel, "VuePage", 'client:only="vue"'));
  body.push(`</CompareRow>`);

  cases.forEach((item, index) => {
    const title = examplesText[locale][slug]?.[item.id] ?? item.title;
    for (const framework of ["react", "solid", "angular", "vue"]) {
      const source = example[framework](slug, item.id);
      if (!source) throw new Error(`Missing ${framework} example demo for ${slug}/${item.id}`);
      const specifier =
        framework === "angular" ? angularWrapper(slug, item.id, source) : rel(source);
      imports.push(`import ${cap(framework)}${index} from ${JSON.stringify(specifier)};`);
    }
    body.push(`<CompareRow title=${attr(title)}>`);
    body.push(
      pane(
        "react",
        `/?bare=1&c=${slug}&fw=react&example=${item.id}`,
        openLabel,
        `React${index}`,
        'client:only="react"',
      ),
    );
    body.push(
      pane(
        "solid",
        `/?bare=1&c=${slug}&fw=solid&example=${item.id}`,
        openLabel,
        `Solid${index}`,
        'client:only="solid"',
      ),
    );
    body.push(
      pane(
        "angular",
        `/?bare=1&c=${slug}&fw=angular&example=${item.id}`,
        openLabel,
        `Angular${index}`,
        'client:only="@analogjs/astro-angular"',
      ),
    );
    body.push(
      pane(
        "vue",
        `/?bare=1&c=${slug}&fw=vue&example=${item.id}`,
        openLabel,
        `Vue${index}`,
        'client:only="vue"',
      ),
    );
    body.push(`</CompareRow>`);
  });

  return `---\n${imports.join("\n")}\n---\n\n${body.join("\n")}\n`;
}

function write(file, content) {
  const dir = path.dirname(file);
  mkdirSync(dir, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, content);
  renameSync(tmp, file);
}

mkdirSync(OUT, { recursive: true });

// Turbo runs the gallery and website typechecks in parallel; both regenerate
// the same files. A lock keeps the two writers from renaming over each other.
const lock = path.join(OUT, ".lock");
let lockFd;
for (let attempt = 0; attempt < 600; attempt += 1) {
  try {
    lockFd = openSync(lock, "wx");
    break;
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    try {
      if (Date.now() - statSync(lock).mtimeMs > 30_000) unlinkSync(lock);
    } catch {
      // The other writer released it between the check and the unlink.
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}
if (lockFd === undefined) throw new Error("gen-compare: could not acquire the output lock");

try {
  const registry = [];
  for (const locale of ["en", "zh"]) {
    const loaders = [];
    for (const slug of Object.keys(EXAMPLES)) {
      if (!titles[slug]) throw new Error(`Unknown slug ${slug}`);
      write(path.join(OUT, locale, `${slug}.astro`), rows(locale, slug));
      loaders.push(`    ${JSON.stringify(slug)}: () => import("./${locale}/${slug}.astro"),`);
    }
    registry.push(`  ${locale}: {\n${loaders.join("\n")}\n  },`);
  }

  write(
    path.join(OUT, "registry.ts"),
    `export type CompareRowsModule = { default: unknown };\n` +
      `export type CompareRowsLoader = () => Promise<CompareRowsModule>;\n\n` +
      `export const ROW_LOADERS: Record<"en" | "zh", Record<string, CompareRowsLoader>> = {\n` +
      `${registry.join("\n")}\n};\n`,
  );

  console.log(`generated compare rows for ${Object.keys(EXAMPLES).length} components × 2 locales`);
} finally {
  closeSync(lockFd);
  try {
    unlinkSync(lock);
  } catch {
    // Another writer may have already cleared the stale lock.
  }
}
