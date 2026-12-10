import DATA_EN from "./content/design-system.json";
import DATA_ZH from "./content/zh/design-system.json";
import type { Locale } from "./i18n";

export type DesignSystemPreview =
  | {
      type: "chip";
      kind: string;
      light: string;
      dark: string;
      surfaceLight: string;
      surfaceDark: string;
    }
  | { type: "corner"; radius: string }
  | { type: "lift"; light: string; dark: string; surfaceLight: string; surfaceDark: string }
  | { type: "type"; family?: string; text: string; mono?: boolean; size?: string }
  | { type: "space"; width: number }
  | { type: "ring" }
  | { type: "stack"; depth: number };

export type DesignSystemRow = {
  preview: DesignSystemPreview;
  name: string;
  token?: string;
  note?: string;
  light?: string;
  dark?: string;
  value?: string;
};

export type DesignSystemSection = {
  heading?: string;
  note?: string;
  rows?: DesignSystemRow[];
};

export type DesignSystemCard = {
  key: string;
  path: string;
  title: string;
  count: number;
};

export type DesignSystemIcon = { name: string; title: string };

export type DesignSystemPage = {
  key: string;
  path: string;
  title: string;
  lead: string;
  counts: { sections?: number; rows?: number; cards?: number; icons?: number };
  data: {
    sections?: DesignSystemSection[];
    cards?: DesignSystemCard[];
    icons?: DesignSystemIcon[];
  };
};

// Script-generated content: the generator owns the shape, the guard checks the keys.
const DATA: Record<Locale, { pages: DesignSystemPage[] }> = {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  en: DATA_EN as { pages: DesignSystemPage[] },
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion
  zh: DATA_ZH as { pages: DesignSystemPage[] },
};

export const DESIGN_SYSTEM_ENTRY = "/design-system";

const PAGES = new Map<Locale, DesignSystemPage[]>();

export function designSystemPagesFor(locale: Locale): DesignSystemPage[] {
  const cached = PAGES.get(locale);
  if (cached) return cached;

  const pages = (DATA[locale].pages ?? []).filter((page) => page.key && page.path && page.title);
  PAGES.set(locale, pages);
  return pages;
}

const META = new Map<Locale, Map<string, DesignSystemPage>>();

export function designSystemPageAt(key: string, locale: Locale): DesignSystemPage | undefined {
  let index = META.get(locale);
  if (!index) {
    index = new Map(designSystemPagesFor(locale).map((page) => [page.key, page]));
    META.set(locale, index);
  }
  return index.get(key);
}
