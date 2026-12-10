import { useTranslation } from "react-i18next";
import { useAngularMount, type AngularLoader, type AngularModule } from "./angular-host";

const BASE_DIR = "../../agent-ui-angular/examples";
const BLOCKS_DIR = "../../agent-ui-blocks-angular/examples";
const modules = import.meta.glob<AngularModule>([
  "../../agent-ui-angular/examples/*/*.ts",
  "../../agent-ui-blocks-angular/examples/*/*.ts",
]);
const sources = import.meta.glob<string>(
  ["../../agent-ui-angular/examples/*/*.ts", "../../agent-ui-blocks-angular/examples/*/*.ts"],
  { query: "?raw", import: "default" },
);

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "default" in value) {
    return asText(value.default);
  }
  return String(value);
}

export function loadAngularSource(slug: string, id: string): Promise<string> | null {
  const load = sources[`${BLOCKS_DIR}/${slug}/${id}.ts`] ?? sources[`${BASE_DIR}/${slug}/${id}.ts`];
  return load ? load().then(asText) : null;
}

export function angularExampleLoader(slug: string, id: string): AngularLoader | undefined {
  return modules[`${BLOCKS_DIR}/${slug}/${id}.ts`] ?? modules[`${BASE_DIR}/${slug}/${id}.ts`];
}

/** One Angular example, mounted into the card's preview area. */
export function AngularExample({ slug, id }: { slug: string; id: string }) {
  const { t } = useTranslation("docs");
  const { hostRef, state } = useAngularMount(angularExampleLoader(slug, id));

  if (state === "missing") return <p className="doc-pending">{t("sourceMissing")}</p>;
  return <div ref={hostRef} data-angular={state} />;
}
