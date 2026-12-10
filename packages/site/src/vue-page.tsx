import { useTranslation } from "react-i18next";
import { useVueMount, type VueLoader, type VueModule } from "./vue-host";

const BASE_DIR = "../../agent-ui-vue/pages";
const BLOCKS_DIR = "../../agent-ui-blocks-vue/pages";
const modules = import.meta.glob<VueModule>([
  "../../agent-ui-vue/pages/*.ts",
  "../../agent-ui-blocks-vue/pages/*.ts",
]);
const sources = import.meta.glob<string>(
  ["../../agent-ui-vue/pages/*.ts", "../../agent-ui-blocks-vue/pages/*.ts"],
  { query: "?raw", import: "default" },
);

export function loadVuePageSource(slug: string): Promise<string> | null {
  return sources[`${BLOCKS_DIR}/${slug}.ts`]?.() ?? sources[`${BASE_DIR}/${slug}.ts`]?.() ?? null;
}

export function vuePageLoader(slug: string): VueLoader | undefined {
  return modules[`${BLOCKS_DIR}/${slug}.ts`] ?? modules[`${BASE_DIR}/${slug}.ts`];
}

/** The page-level Vue demo: one file per component, mirroring `pages/<slug>.ts`. */
export function VuePage({ slug }: { slug: string }) {
  const { t } = useTranslation("docs");
  const { hostRef, state } = useVueMount(vuePageLoader(slug));

  if (state === "missing") return <p className="doc-pending">{t("pending")}</p>;
  return <div ref={hostRef} data-vue={state} />;
}
