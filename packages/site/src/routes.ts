import { AGENT_COMPONENTS } from "@danzatsu/agent-ui-core/manifest";
import designEn from "./content/design-system.json";
import designZh from "./content/zh/design-system.json";
import guidesEn from "./i18n/content/en/guides.json";
import guidesZh from "./i18n/content/zh/guides.json";
import commonEn from "./i18n/locales/en/common.json";
import commonZh from "./i18n/locales/zh/common.json";

export type SiteLocale = "en" | "zh";
export type AppLocale = SiteLocale;

type PageEntry = { key: string; title: string };

const TITLES: Record<SiteLocale, Record<string, string>> = {
  en: commonEn.titles,
  zh: commonZh.titles,
};
const DESIGN: Record<SiteLocale, readonly PageEntry[]> = {
  en: designEn.pages,
  zh: designZh.pages,
};
const GUIDES: Record<SiteLocale, readonly PageEntry[]> = {
  en: guidesEn.pages,
  zh: guidesZh.pages,
};

const COMMON: Record<AppLocale, typeof commonEn> = { en: commonEn, zh: commonZh };

const fill = (template: string, title: string) => template.replace("{{title}}", title);

export const homeTitle = (locale: SiteLocale) => TITLES[locale].home ?? "";
export const libraryTitle = (locale: SiteLocale) => TITLES[locale].library ?? "";
export const componentTitle = (locale: SiteLocale, title: string) =>
  fill(TITLES[locale].component ?? "", title);
export const designSystemTitle = (locale: SiteLocale, key: string) => {
  const page = DESIGN[locale].find((entry) => entry.key === key);
  return key === "overview" || !page
    ? (TITLES[locale].designSystem ?? "")
    : fill(TITLES[locale].designSystemPage ?? "", page.title);
};
export const guideTitle = (locale: SiteLocale, key: string) => {
  const page = GUIDES[locale].find((entry) => entry.key === key);
  return key === "introduction" || !page
    ? (TITLES[locale].docs ?? "")
    : fill(TITLES[locale].docsPage ?? "", page.title);
};

export const designSystemKeys = (locale: SiteLocale) => DESIGN[locale].map((entry) => entry.key);
export const guideKeys = (locale: SiteLocale) => GUIDES[locale].map((entry) => entry.key);

export type SiteRoute = { path: string; title: string; lang: "en" | "zh-CN" };

export const SITE_ROUTES: SiteRoute[] = (["en", "zh"] as const).flatMap((locale) => {
  const prefix = locale === "zh" ? "/zh" : "";
  const lang = locale === "zh" ? ("zh-CN" as const) : ("en" as const);
  const paths: SiteRoute[] = [
    { path: prefix || "/", title: homeTitle(locale), lang },
    { path: `${prefix}/components`, title: libraryTitle(locale), lang },
  ];
  for (const entry of AGENT_COMPONENTS) {
    paths.push({
      path: `${prefix}/components/${entry.slug}`,
      title: componentTitle(locale, entry.title),
      lang,
    });
  }
  paths.push({
    path: `${prefix}/design-system`,
    title: designSystemTitle(locale, "overview"),
    lang,
  });
  for (const key of designSystemKeys(locale)) {
    paths.push({
      path: `${prefix}/design-system/${key}`,
      title: designSystemTitle(locale, key),
      lang,
    });
  }
  paths.push({ path: `${prefix}/docs`, title: guideTitle(locale, "introduction"), lang });
  for (const key of guideKeys(locale)) {
    paths.push({ path: `${prefix}/docs/${key}`, title: guideTitle(locale, key), lang });
  }
  return paths;
});

export type AppRoute = {
  path: string;
  locale: AppLocale;
  title: string;
};

export function localePath(locale: AppLocale, path: string): string {
  if (locale === "zh") return path === "/" ? "/zh" : `/zh${path}`;
  return path === "/" ? "/" : path;
}

export const componentPath = (locale: AppLocale, slug: string) =>
  localePath(locale, `/components/${slug}`);

function localeRoutes(locale: AppLocale): AppRoute[] {
  const titles = COMMON[locale].titles;
  const routes: AppRoute[] = [
    { path: localePath(locale, "/"), locale, title: titles.home ?? "" },
    { path: localePath(locale, "/components"), locale, title: titles.library ?? "" },
    { path: localePath(locale, "/design-system"), locale, title: titles.designSystem ?? "" },
    { path: localePath(locale, "/docs"), locale, title: titles.docs ?? "" },
  ];

  for (const page of DESIGN[locale]) {
    if (page.key === "overview") continue;
    routes.push({
      path: localePath(locale, `/design-system/${page.key}`),
      locale,
      title: fill(titles.designSystemPage ?? "", page.title),
    });
  }

  for (const page of GUIDES[locale]) {
    if (page.key === "introduction") continue;
    routes.push({
      path: localePath(locale, `/docs/${page.key}`),
      locale,
      title: fill(titles.docsPage ?? "", page.title),
    });
  }

  return routes;
}

export const APP_ROUTES: AppRoute[] = [...localeRoutes("en"), ...localeRoutes("zh")];
