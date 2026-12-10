import { useTranslation } from "react-i18next";
import { useAngularMount, type AngularLoader, type AngularModule } from "./angular-host";

const BASE_DIR = "../../agent-ui-angular/pages";
const BLOCKS_DIR = "../../agent-ui-blocks-angular/pages";
const modules = import.meta.glob<AngularModule>([
  "../../agent-ui-angular/pages/*.ts",
  "../../agent-ui-blocks-angular/pages/*.ts",
]);
const sources = import.meta.glob<string>(
  ["../../agent-ui-angular/pages/*.ts", "../../agent-ui-blocks-angular/pages/*.ts"],
  { query: "?raw", import: "default" },
);

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && "default" in value) {
    return asText(value.default);
  }
  return String(value);
}

export function loadAngularPageSource(slug: string): Promise<string> | null {
  const load = sources[`${BLOCKS_DIR}/${slug}.ts`] ?? sources[`${BASE_DIR}/${slug}.ts`];
  return load ? load().then(asText) : null;
}

export function angularPageLoader(slug: string): AngularLoader | undefined {
  return modules[`${BLOCKS_DIR}/${slug}.ts`] ?? modules[`${BASE_DIR}/${slug}.ts`];
}

/** The page-level Angular demo: one file per component, mirroring `pages/<slug>.ts`. */
export function AngularPage({ slug }: { slug: string }) {
  const { t } = useTranslation("docs");
  const { hostRef, state } = useAngularMount(angularPageLoader(slug));

  if (state === "missing") return <p className="doc-pending">{t("pending")}</p>;
  return <div ref={hostRef} data-angular={state} />;
}
