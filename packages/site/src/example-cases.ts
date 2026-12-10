import { lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";
import { EXAMPLES } from "./examples/catalog";
import type { ExampleCase } from "./examples/catalog";
import { i18n } from "./i18n";
import type { Locale } from "./i18n";

const modules = import.meta.glob<{ default: ComponentType }>("./examples/*/*.tsx");
const texts = import.meta.glob<string>("./examples/*/*.tsx", {
  query: "?raw",
  import: "default",
});

export type ExampleInstance = ExampleCase & {
  slug: string;
  Component: LazyExoticComponent<ComponentType>;
  loadSource: () => Promise<string>;
};

const cache = new Map<string, ExampleInstance[]>();

export function examplesFor(slug: string, locale: Locale): ExampleInstance[] {
  const cacheKey = `${slug}:${locale}`;
  const cached = cache.get(cacheKey);
  if (cached) return cached;

  const cases = EXAMPLES[slug] ?? [];
  const instances = cases.flatMap((item): ExampleInstance[] => {
    const key = `./examples/${slug}/${item.id}.tsx`;
    const loader = modules[key];
    const loadSource = texts[key];
    if (!loader || !loadSource) {
      console.warn(`Missing example module for ${key}`);
      return [];
    }
    const title = i18n.t(`${slug}.${item.id}`, { ns: "examples", lng: locale });
    return [{ ...item, title, slug, Component: lazy(loader), loadSource }];
  });

  cache.set(cacheKey, instances);
  return instances;
}
