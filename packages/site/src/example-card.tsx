import { createElement, Suspense, useState } from "react";
import { useTranslation } from "react-i18next";
import { CodeBlock } from "./docs-ui";
import type { ExampleInstance } from "./example-cases";
import { AngularExample, loadAngularSource } from "./example-angular";
import { loadSolidSource, SolidExample } from "./example-solid";
import { loadVueSource, VueExample } from "./example-vue";
import { FRAMEWORK_LABELS, FRAMEWORKS, type Framework } from "./frameworks";
import { layerOf } from "./site/data";

export function ExampleCard({ example }: { example: ExampleInstance }) {
  const { t } = useTranslation("docs");
  const [view, setView] = useState<"preview" | "code">("preview");
  const [framework, setFramework] = useState<Framework>("react");
  const [code, setCode] = useState<{ framework: Framework; text: string } | null>(null);
  const [failed, setFailed] = useState<Record<Framework, boolean>>({
    react: false,
    solid: false,
    angular: false,
    vue: false,
  });
  const [loading, setLoading] = useState<Framework | null>(null);

  const ensureCode = (target: Framework) => {
    if (code?.framework === target || loading === target || failed[target]) return;
    const load =
      target === "react"
        ? example.loadSource()
        : target === "angular"
          ? loadAngularSource(example.slug, example.id)
          : target === "vue"
            ? loadVueSource(example.slug, example.id)
            : loadSolidSource(example.slug, example.id);
    if (!load) {
      setFailed((state) => ({ ...state, [target]: true }));
      return;
    }
    setLoading(target);
    void (async () => {
      try {
        const text = await load;
        setCode({ framework: target, text });
      } catch {
        setFailed((state) => ({ ...state, [target]: true }));
      } finally {
        setLoading(null);
      }
    })();
  };

  const showCode = () => {
    setView("code");
    ensureCode(framework);
  };

  return (
    <div className="example">
      <div className="example__head">
        <h3 className="doc__h3">{example.title}</h3>
        <div className="example__tools">
          <div className="segmented example__fw" role="radiogroup" aria-label={t("framework")}>
            {FRAMEWORKS.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={framework === value}
                onClick={() => {
                  setFramework(value);
                  if (view === "code") ensureCode(value);
                }}
              >
                {FRAMEWORK_LABELS[value]}
              </button>
            ))}
          </div>
          <div
            className="segmented"
            role="tablist"
            aria-label={t("example.view", { title: example.title })}
          >
            <button
              type="button"
              role="tab"
              aria-selected={view === "preview"}
              onClick={() => setView("preview")}
            >
              {t("preview")}
            </button>
            <button type="button" role="tab" aria-selected={view === "code"} onClick={showCode}>
              {t("code")}
            </button>
          </div>
        </div>
      </div>

      {view === "preview" ? (
        <div className="example__preview">
          {framework === "react" ? (
            <Suspense fallback={<p className="doc-pending">{t("loading")}</p>}>
              {createElement(example.Component)}
            </Suspense>
          ) : framework === "angular" ? (
            <AngularExample slug={example.slug} id={example.id} />
          ) : framework === "solid" ? (
            <SolidExample slug={example.slug} id={example.id} />
          ) : (
            <VueExample slug={example.slug} id={example.id} />
          )}
        </div>
      ) : loading === framework ? (
        <p className="doc-pending">{t("example.loadingCode")}</p>
      ) : failed[framework] ? (
        <p className="doc-pending">{t("sourceMissing")}</p>
      ) : code?.framework === framework ? (
        <CodeBlock
          code={code.text}
          filename={
            framework === "react"
              ? `examples/${example.slug}/${example.id}.tsx`
              : framework === "angular"
                ? `packages/${
                    layerOf(example.slug) === "block"
                      ? "agent-ui-blocks-angular"
                      : "agent-ui-angular"
                  }/examples/${example.slug}/${example.id}.ts`
                : framework === "solid"
                  ? `packages/${
                      layerOf(example.slug) === "block" ? "agent-ui-blocks-solid" : "agent-ui-solid"
                    }/examples/${example.slug}/${example.id}.tsx`
                  : `packages/${
                      layerOf(example.slug) === "block" ? "agent-ui-blocks-vue" : "agent-ui-vue"
                    }/examples/${example.slug}/${example.id}.ts`
          }
        />
      ) : (
        <p className="doc-pending">{t("example.loadingCode")}</p>
      )}
    </div>
  );
}
