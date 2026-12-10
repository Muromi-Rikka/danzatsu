import { lazy } from "react";
import type { ComponentType, LazyExoticComponent } from "react";

const pageModules = import.meta.glob<{ default: ComponentType }>("./pages/*.tsx");
const exampleModules = import.meta.glob<{ default: ComponentType }>("./examples/*/*.tsx");

export const DEMO_PAGES = new Map<string, LazyExoticComponent<ComponentType>>(
  Object.entries(pageModules).map(([path, loader]) => [
    path.slice("./pages/".length, -".tsx".length),
    lazy(loader),
  ]),
);

export function demoFor(slug: string): LazyExoticComponent<ComponentType> | undefined {
  return DEMO_PAGES.get(slug);
}

export function exampleFor(
  slug: string,
  id: string,
): LazyExoticComponent<ComponentType> | undefined {
  const loader = exampleModules[`./examples/${slug}/${id}.tsx`];
  return loader ? lazy(loader) : undefined;
}
