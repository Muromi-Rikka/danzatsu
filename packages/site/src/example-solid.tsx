import { useTranslation } from "react-i18next";
import { useSolidMount, type SolidLoader, type SolidModule } from "./solid-host";

const BASE_DIR = "../../agent-ui-solid/examples";
const BLOCKS_DIR = "../../agent-ui-blocks-solid/examples";
const modules = import.meta.glob<SolidModule>([
  "../../agent-ui-solid/examples/*/*.tsx",
  "../../agent-ui-blocks-solid/examples/*/*.tsx",
]);
const sources = import.meta.glob<string>(
  ["../../agent-ui-solid/examples/*/*.tsx", "../../agent-ui-blocks-solid/examples/*/*.tsx"],
  { query: "?raw", import: "default" },
);

export function loadSolidSource(slug: string, id: string): Promise<string> | null {
  return (
    sources[`${BLOCKS_DIR}/${slug}/${id}.tsx`]?.() ??
    sources[`${BASE_DIR}/${slug}/${id}.tsx`]?.() ??
    null
  );
}

export function SolidExample({ slug, id }: { slug: string; id: string }) {
  const { t } = useTranslation("docs");
  const loader: SolidLoader | undefined =
    modules[`${BLOCKS_DIR}/${slug}/${id}.tsx`] ?? modules[`${BASE_DIR}/${slug}/${id}.tsx`];
  const { hostRef, state } = useSolidMount(loader);

  if (state === "missing") return <p className="doc-pending">{t("sourceMissing")}</p>;
  return <div ref={hostRef} data-solid={state} />;
}
