import { useTranslation } from "react-i18next";
import { useSolidMount, type SolidLoader, type SolidModule } from "./solid-host";

const BASE_DIR = "../../agent-ui-solid/pages";
const BLOCKS_DIR = "../../agent-ui-blocks-solid/pages";
const modules = import.meta.glob<SolidModule>([
  "../../agent-ui-solid/pages/*.tsx",
  "../../agent-ui-blocks-solid/pages/*.tsx",
]);
const sources = import.meta.glob<string>(
  ["../../agent-ui-solid/pages/*.tsx", "../../agent-ui-blocks-solid/pages/*.tsx"],
  { query: "?raw", import: "default" },
);

export function loadSolidPageSource(slug: string): Promise<string> | null {
  return sources[`${BLOCKS_DIR}/${slug}.tsx`]?.() ?? sources[`${BASE_DIR}/${slug}.tsx`]?.() ?? null;
}

export function solidPageLoader(slug: string): SolidLoader | undefined {
  return modules[`${BLOCKS_DIR}/${slug}.tsx`] ?? modules[`${BASE_DIR}/${slug}.tsx`];
}

/** The page-level Solid demo: one file per component, mirroring `pages/<slug>.tsx`. */
export function SolidPage({ slug }: { slug: string }) {
  const { t } = useTranslation("docs");
  const { hostRef, state } = useSolidMount(solidPageLoader(slug));

  if (state === "missing") return <p className="doc-pending">{t("pending")}</p>;
  return <div ref={hostRef} data-solid={state} />;
}
