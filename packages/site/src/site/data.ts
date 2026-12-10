import { AGENT_COMPONENTS } from "@danzatsu/agent-ui-core/manifest";
import type { DocIndexEntry } from "../docs-ui";
import { i18n } from "../i18n";
import type { Locale } from "../i18n";
import { GROUPS, groupForSlug, groupLabel } from "../nav";
import type { GroupId } from "../nav";

export const REACT_URL = "https://react.dev";
export const DOCS_ENTRY = "/docs";

export type LibraryItem = {
  slug: string;
  title: string;
  layer: "primitive" | "block";
  description: string;
  exportName: string;
  groupId: GroupId;
  groupLabel: string;
};

const ITEMS = new Map<Locale, LibraryItem[]>();
const BY_SLUG = new Map<Locale, Map<string, LibraryItem>>();

export function libraryFor(locale: Locale): LibraryItem[] {
  const cached = ITEMS.get(locale);
  if (cached) return cached;

  const items = AGENT_COMPONENTS.map((item) => {
    const group = groupForSlug(item.slug) ?? GROUPS[0];
    return {
      slug: item.slug,
      title: item.title,
      layer: item.layer,
      description: i18n.t(`${item.slug}.summary`, { ns: "components", lng: locale }),
      exportName: item.exportName,
      groupId: group.id,
      groupLabel: groupLabel(group, locale),
    };
  });
  ITEMS.set(locale, items);
  return items;
}

export function libraryBySlug(locale: Locale): Map<string, LibraryItem> {
  const cached = BY_SLUG.get(locale);
  if (cached) return cached;

  const index = new Map(libraryFor(locale).map((item) => [item.slug, item]));
  BY_SLUG.set(locale, index);
  return index;
}

export function docEntry(slug: string, locale: Locale): DocIndexEntry | undefined {
  const item = libraryBySlug(locale).get(slug);
  if (!item) return undefined;
  return { slug: item.slug, title: item.title, description: item.description };
}

/** Matches the current language and the other one, so English words still find 中文 cards. */
export function matchesLibraryQuery(locale: Locale, item: LibraryItem, query: string): boolean {
  if (!query) return true;
  const other = libraryBySlug(locale === "en" ? "zh" : "en").get(item.slug);
  const haystack = [item.title, item.description, other?.title, other?.description];
  return haystack.some((value) => value?.toLowerCase().includes(query));
}

export const COMPONENT_COUNT = AGENT_COMPONENTS.length;
export const GROUP_COUNT = GROUPS.length;

const LAYER_BY_SLUG = new Map(AGENT_COMPONENTS.map((entry) => [entry.slug, entry.layer]));

export function layerOf(slug: string): "primitive" | "block" {
  return LAYER_BY_SLUG.get(slug) ?? "block";
}

export function importLine(item: LibraryItem): string {
  return `import { ${item.exportName} } from "${
    item.layer === "block" ? "@danzatsu/agent-ui-blocks" : "@danzatsu/agent-ui"
  }/${item.slug}";`;
}

type FooterLink = { label: string; href?: string; external?: boolean };
type FooterColumn = { heading: string; links: FooterLink[] };

export function footerColumns(locale: Locale): FooterColumn[] {
  const t = (key: string) => i18n.t(key, { ns: "common", lng: locale });
  return [
    {
      heading: t("footer.site"),
      links: [
        { label: t("footer.home"), href: "/" },
        { label: t("footer.components"), href: "/components" },
        { label: t("footer.docs"), href: DOCS_ENTRY },
        { label: t("footer.designSystem"), href: "/design-system" },
      ],
    },
    {
      heading: t("footer.library"),
      links: GROUPS.map((group) => ({
        label: groupLabel(group, locale),
        href: `/components?group=${group.id}`,
      })),
    },
    {
      heading: t("footer.project"),
      links: [
        { label: "React 19", href: REACT_URL, external: true },
        { label: t("footer.license") },
      ],
    },
  ];
}
