import i18next from "i18next";
import { initReactI18next } from "react-i18next";
import enCommon from "./locales/en/common.json";
import enComponents from "./locales/en/components.json";
import enDocs from "./locales/en/docs.json";
import enExamples from "./locales/en/examples.json";
import zhCommon from "./locales/zh/common.json";
import zhComponents from "./locales/zh/components.json";
import zhDocs from "./locales/zh/docs.json";
import zhExamples from "./locales/zh/examples.json";

export type Locale = "en" | "zh";

export const LOCALES = ["en", "zh"] as const;

/** The one i18next instance the gallery writes to and reads from. */
export const i18n = i18next;

const EXTERNAL = /^(?:https?:|mailto:|#)/;

export function htmlLang(locale: Locale): "zh-CN" | "en" {
  return locale === "zh" ? "zh-CN" : "en";
}

function setHtmlLang(locale: Locale): void {
  document.documentElement.lang = htmlLang(locale);
}

export async function initI18n(locale: Locale): Promise<void> {
  await i18n.use(initReactI18next).init({
    lng: locale,
    fallbackLng: "en",
    supportedLngs: ["en", "zh"],
    defaultNS: "common",
    ns: ["common", "components", "examples", "docs"],
    resources: {
      en: { common: enCommon, components: enComponents, examples: enExamples, docs: enDocs },
      zh: { common: zhCommon, components: zhComponents, examples: zhExamples, docs: zhDocs },
    },
    interpolation: { escapeValue: false },
    initAsync: false,
  });
  setHtmlLang(locale);
}

export function splitLocalePath(pathname: string): { locale: "zh" | null; path: string } {
  if (pathname === "/zh" || pathname === "/zh/") return { locale: "zh", path: "/" };
  if (pathname.startsWith("/zh/")) return { locale: "zh", path: pathname.slice(3) };
  return { locale: null, path: pathname };
}

export function withLocale(href: string, locale: Locale): string {
  if (EXTERNAL.test(href)) return href;

  const hashIndex = href.indexOf("#");
  const hash = hashIndex === -1 ? "" : href.slice(hashIndex);
  const target = hashIndex === -1 ? href : href.slice(0, hashIndex);
  const queryIndex = target.indexOf("?");
  const query = queryIndex === -1 ? "" : target.slice(queryIndex);
  let path = queryIndex === -1 ? target : target.slice(0, queryIndex);

  if (path === "/zh") path = "/";
  else if (path.startsWith("/zh/")) path = path.slice(3);
  if (path === "") path = "/";

  if (locale === "zh") path = path === "/" ? "/zh" : `/zh${path}`;
  return `${path}${query}${hash}`;
}
