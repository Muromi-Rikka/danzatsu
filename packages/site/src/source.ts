const sourceModules = import.meta.glob<string>("./pages/*.tsx", {
  query: "?raw",
  import: "default",
});

export function loadSource(slug: string): Promise<string> | null {
  return sourceModules[`./pages/${slug}.tsx`]?.() ?? null;
}
