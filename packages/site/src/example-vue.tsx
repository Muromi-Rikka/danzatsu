import { useTranslation } from "react-i18next";
import { useVueMount, type VueLoader, type VueModule } from "./vue-host";

const BASE_DIR = "../../agent-ui-vue/examples";
const BLOCKS_DIR = "../../agent-ui-blocks-vue/examples";
const modules = import.meta.glob<VueModule>([
  "../../agent-ui-vue/examples/*/*.ts",
  "../../agent-ui-blocks-vue/examples/*/*.ts",
]);
const sources = import.meta.glob<string>(
  ["../../agent-ui-vue/examples/*/*.ts", "../../agent-ui-blocks-vue/examples/*/*.ts"],
  { query: "?raw", import: "default" },
);

export function loadVueSource(slug: string, id: string): Promise<string> | null {
  return (
    sources[`${BLOCKS_DIR}/${slug}/${id}.ts`]?.() ??
    sources[`${BASE_DIR}/${slug}/${id}.ts`]?.() ??
    null
  );
}

export function VueExample({ slug, id }: { slug: string; id: string }) {
  const { t } = useTranslation("docs");
  const loader: VueLoader | undefined =
    modules[`${BLOCKS_DIR}/${slug}/${id}.ts`] ?? modules[`${BASE_DIR}/${slug}/${id}.ts`];
  const { hostRef, state } = useVueMount(loader);

  if (state === "missing") return <p className="doc-pending">{t("sourceMissing")}</p>;
  return <div ref={hostRef} data-vue={state} />;
}
