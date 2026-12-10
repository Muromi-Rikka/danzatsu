import DATA_EN from "./i18n/content/en/guides.json";
import DATA_ZH from "./i18n/content/zh/guides.json";
import type { Locale } from "./i18n";

export type GuideBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: string[] }
  | { kind: "code"; language: string; filename?: string; code: string }
  | { kind: "table"; columns: string[]; rows: string[][] }
  | { kind: "groups"; columns: string[] }
  | { kind: "links"; items: { label: string; href: string; detail?: string }[] };

export type GuideSection = { heading: string; blocks: GuideBlock[] };

export type GuidePageData = {
  key: string;
  path: string;
  title: string;
  lead: string;
  sections: GuideSection[];
};

// Hand-written content: the JSON is the source, the guard checks its wording.
const DATA: Record<Locale, { pages: GuidePageData[] }> = {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  en: DATA_EN as { pages: GuidePageData[] },
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  zh: DATA_ZH as { pages: GuidePageData[] },
};

export const GUIDES_ENTRY = "/docs";

const PAGES = new Map<Locale, GuidePageData[]>();

export function guidePagesFor(locale: Locale): GuidePageData[] {
  const cached = PAGES.get(locale);
  if (cached) return cached;

  const pages = (DATA[locale].pages ?? []).filter((page) => page.key && page.path && page.title);
  PAGES.set(locale, pages);
  return pages;
}

const META = new Map<Locale, Map<string, GuidePageData>>();

export function guidePageAt(key: string, locale: Locale): GuidePageData | undefined {
  let index = META.get(locale);
  if (!index) {
    index = new Map(guidePagesFor(locale).map((page) => [page.key, page]));
    META.set(locale, index);
  }
  return index.get(key);
}
