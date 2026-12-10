import {
  createElement,
  Suspense,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import {
  CodeBlock,
  CopyButton,
  DocGroups,
  DocLink,
  DocProse,
  KeyboardTable,
  PropsTable,
  slugify,
  type DocFile,
  type DocIndexEntry,
  type DocSection,
} from "./docs-ui";
import { ExampleCard } from "./example-card";
import { examplesFor } from "./example-cases";
import { useLocale } from "./i18n/provider";
import { LibraryCard } from "./library-card";
import { groupLabel, type Group } from "./nav";
import { PromptBar } from "./prompt-bar";
import { COMPONENT_COUNT, GROUP_COUNT, libraryBySlug, type LibraryItem } from "./site/data";
import { EyeIcon, ResetIcon } from "./site/icons";
import type { Theme } from "./site/theme";
import { loadSource } from "./source";
import { AngularPage, loadAngularPageSource } from "./angular-page";
import { FRAMEWORK_LABELS, FRAMEWORKS, type Framework } from "./frameworks";
import { loadSolidPageSource, SolidPage } from "./solid-page";
import { loadVuePageSource, VuePage } from "./vue-page";

const enDocs = import.meta.glob<{ default: DocFile }>("./content/docs/*.json");
const zhDocs = import.meta.glob<{ default: DocFile }>("./content/zh/docs/*.json");

/** Canonical English section names; the anchors stay stable across languages. */
const EN_HEADINGS: Record<string, string> = {
  Props: "API reference",
  Keyboard: "Keyboard interactions",
  Responsive: "Responsive behavior",
};

const SECTION_KEYS: Record<string, string> = {
  "When to use": "sections.whenToUse",
  "When not to use": "sections.whenNotToUse",
  Usage: "sections.usage",
  Props: "sections.props",
  Keyboard: "sections.keyboard",
  Accessibility: "sections.accessibility",
  Motion: "sections.motion",
  Responsive: "sections.responsive",
};

const WIDTHS = [320, 520, 760] as const;

const USAGE_BLOCK = /```(?:tsx|ts|jsx|js)?\n([\s\S]*?)\n```/;

function useDoc(slug: string, locale: "en" | "zh"): DocFile | null {
  const [loaded, setLoaded] = useState<{ key: string; doc: DocFile } | null>(null);

  useEffect(() => {
    let active = true;
    const loader =
      locale === "zh"
        ? zhDocs[`./content/zh/docs/${slug}.json`]
        : enDocs[`./content/docs/${slug}.json`];
    if (!loader) return;

    const load = async () => {
      const module = await loader();
      if (active) setLoaded({ key: `${locale}:${slug}`, doc: module.default });
    };

    void load().catch(() => undefined);

    return () => {
      active = false;
    };
  }, [slug, locale]);

  return loaded?.key === `${locale}:${slug}` ? loaded.doc : null;
}

type DocPageProps = {
  entry: DocIndexEntry;
  demo: LazyExoticComponent<ComponentType> | undefined;
  group: Group;
  width: number;
  onWidthChange: (width: number) => void;
  onNavigate: (href: string) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

export function DocPage({
  entry,
  demo,
  group,
  width,
  onWidthChange,
  onNavigate,
  theme,
  setTheme,
}: DocPageProps) {
  const { t } = useTranslation("docs");
  const { locale } = useLocale();
  const doc = useDoc(entry.slug, locale);
  const examples = examplesFor(entry.slug, locale);
  const component = libraryBySlug(locale).get(entry.slug);
  const exportName = component?.exportName ?? entry.title.replace(/[^A-Za-z0-9]/g, "");
  const pkg = component?.layer === "block" ? "@danzatsu/agent-ui-blocks" : "@danzatsu/agent-ui";
  const importLine = `import { ${exportName} } from "${pkg}/${entry.slug}";`;

  const [view, setView] = useState<"preview" | "code">("preview");
  const [framework, setFramework] = useState<Framework>("react");
  const [previewKey, setPreviewKey] = useState(0);
  const [source, setSource] = useState<{ slug: string; text: string | null } | null>(null);
  const [solidSource, setSolidSource] = useState<{ slug: string; text: string | null } | null>(
    null,
  );
  const [angularSource, setAngularSource] = useState<{ slug: string; text: string | null } | null>(
    null,
  );
  const [vueSource, setVueSource] = useState<{ slug: string; text: string | null } | null>(null);
  const [viewOpen, setViewOpen] = useState(false);
  const viewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (view !== "preview") return;
    const onKey = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== "r" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.repeat ||
        event.defaultPrevented
      ) {
        return;
      }
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        target.closest(
          "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='combobox']",
        )
      ) {
        return;
      }
      event.preventDefault();
      setPreviewKey((key) => key + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view]);

  useEffect(() => {
    if (!viewOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (event.target instanceof Node && !viewRef.current?.contains(event.target)) {
        setViewOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setViewOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [viewOpen]);

  const requestSource = (
    loader: Promise<string> | null,
    set: (value: { slug: string; text: string | null }) => void,
  ) => {
    const slug = entry.slug;
    if (!loader) {
      set({ slug, text: null });
      return;
    }
    set({ slug, text: "" });
    void (async () => {
      try {
        set({ slug, text: await loader });
      } catch {
        set({ slug, text: null });
      }
    })();
  };

  const ensureSource = (target: Framework) => {
    if (target === "react") {
      if (source?.slug === entry.slug) return;
      requestSource(loadSource(entry.slug), setSource);
      return;
    }
    if (target === "angular") {
      if (angularSource?.slug === entry.slug) return;
      requestSource(loadAngularPageSource(entry.slug), setAngularSource);
      return;
    }
    if (target === "vue") {
      if (vueSource?.slug === entry.slug) return;
      requestSource(loadVuePageSource(entry.slug), setVueSource);
      return;
    }
    if (solidSource?.slug === entry.slug) return;
    requestSource(loadSolidPageSource(entry.slug), setSolidSource);
  };

  const showCode = () => {
    setView("code");
    ensureSource(framework);
  };

  const selectFramework = (next: Framework) => {
    setFramework(next);
    if (view === "code") ensureSource(next);
  };

  const copySource = async (): Promise<string | null> => {
    if (source?.slug === entry.slug && source.text) return source.text;
    const promise = loadSource(entry.slug);
    if (!promise) return null;
    try {
      const text = await promise;
      setSource({ slug: entry.slug, text });
      return text;
    } catch {
      return null;
    }
  };

  const usage =
    doc?.sections.find((section) => section.title === "Usage")?.body?.match(USAGE_BLOCK)?.[1] ?? "";

  const related = doc
    ? doc.related
        .map((slug) => libraryBySlug(locale).get(slug))
        .filter((item): item is LibraryItem => Boolean(item))
        .slice(0, 4)
    : [];

  const sourceText = source?.slug === entry.slug ? source.text : "";
  const solidText = solidSource?.slug === entry.slug ? solidSource.text : "";
  const angularText = angularSource?.slug === entry.slug ? angularSource.text : "";
  const vueText = vueSource?.slug === entry.slug ? vueSource.text : "";

  return (
    <div className="doc">
      <article className="doc__article">
        <nav className="breadcrumb" aria-label={t("breadcrumb")}>
          <DocLink href="/components" onNavigate={onNavigate}>
            {t("components")}
          </DocLink>
          <span aria-hidden="true">›</span>
          <DocLink href={`/components?group=${group.id}`} onNavigate={onNavigate}>
            {groupLabel(group, locale)}
          </DocLink>
          <span aria-hidden="true">›</span>
          <span aria-current="page">{entry.title}</span>
        </nav>

        <header className="doc__header">
          <div>
            <h1 className="doc__title">{entry.title}</h1>
            <p className="doc__lead">{entry.description}</p>
            <div className="doc__install">
              <span className="doc__install-label">{t("import")}</span>
              <code>{importLine}</code>
              <CopyButton text={importLine} label={t("copyImport")} />
            </div>
          </div>
        </header>

        <section id="preview" className="doc__section doc__section--preview">
          <div className="preview-bar">
            <div className="preview-bar__start">
              <div className="segmented" role="radiogroup" aria-label={t("framework")}>
                {FRAMEWORKS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={framework === value}
                    onClick={() => selectFramework(value)}
                  >
                    {FRAMEWORK_LABELS[value]}
                  </button>
                ))}
              </div>
              <div
                className="segmented"
                role="tablist"
                aria-label={t("tablist", { title: entry.title })}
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

            <div className="preview-bar__end">
              {view === "preview" && (
                <div className="preview-bar__controls">
                  <div
                    className="preview-bar__view"
                    ref={viewRef}
                    data-open={viewOpen || undefined}
                  >
                    <button
                      type="button"
                      className="stage__theme-btn preview-bar__view-btn"
                      aria-label={t("viewSettings")}
                      aria-haspopup="true"
                      aria-expanded={viewOpen}
                      data-tip={t("view")}
                      onClick={() => setViewOpen(!viewOpen)}
                    >
                      <EyeIcon size={14} />
                    </button>

                    {viewOpen && (
                      <div className="preview-bar__sets">
                        <div className="preview-bar__set">
                          <span className="preview-bar__set-label">{t("width")}</span>
                          <div className="segmented">
                            {WIDTHS.map((option) => (
                              <button
                                key={option}
                                type="button"
                                aria-pressed={width === option}
                                onClick={() => onWidthChange(option)}
                              >
                                {option}
                              </button>
                            ))}
                            <button
                              type="button"
                              aria-pressed={width === 0}
                              onClick={() => onWidthChange(0)}
                            >
                              {t("widthFull")}
                            </button>
                          </div>
                        </div>
                        <div className="preview-bar__set">
                          <span className="preview-bar__set-label">{t("theme")}</span>
                          <div
                            className="stage__theme"
                            role="radiogroup"
                            aria-label={t("previewTheme")}
                          >
                            {(["light", "dark"] as const).map((value) => (
                              <button
                                key={value}
                                type="button"
                                role="radio"
                                aria-checked={theme === value}
                                className="stage__theme-btn"
                                onClick={() => setTheme(value)}
                              >
                                {value === "light" ? t("light") : t("dark")}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="stage__theme-btn"
                    aria-label={t("reset")}
                    aria-keyshortcuts="R"
                    data-tip={t("resetTip")}
                    onClick={() => setPreviewKey((key) => key + 1)}
                  >
                    <ResetIcon size={14} />
                  </button>
                </div>
              )}

              <PromptBar
                title={entry.title}
                description={entry.description}
                slug={entry.slug}
                importLine={importLine}
                usage={usage}
                onCopySource={copySource}
              />
            </div>
          </div>

          <div className="stage__shell" data-view={view}>
            {view === "preview" ? (
              <div
                className="gallery__frame"
                style={{ width: width === 0 ? "100%" : `${width}px` }}
              >
                {framework === "react" ? (
                  demo ? (
                    <Suspense
                      key={previewKey}
                      fallback={<p className="doc-pending">{t("loading")}</p>}
                    >
                      {createElement(demo)}
                    </Suspense>
                  ) : (
                    <p className="doc-pending">{t("pending")}</p>
                  )
                ) : framework === "angular" ? (
                  <AngularPage key={previewKey} slug={entry.slug} />
                ) : framework === "solid" ? (
                  <SolidPage key={previewKey} slug={entry.slug} />
                ) : (
                  <VuePage key={previewKey} slug={entry.slug} />
                )}
              </div>
            ) : (
              <SourceView
                text={
                  framework === "react"
                    ? sourceText
                    : framework === "angular"
                      ? angularText
                      : framework === "solid"
                        ? solidText
                        : vueText
                }
                loading={
                  framework === "react"
                    ? source?.slug === entry.slug && source.text === ""
                    : framework === "angular"
                      ? angularSource?.slug === entry.slug && angularSource.text === ""
                      : framework === "solid"
                        ? solidSource?.slug === entry.slug && solidSource.text === ""
                        : vueSource?.slug === entry.slug && vueSource.text === ""
                }
                filename={
                  framework === "angular"
                    ? `packages/${
                        component?.layer === "block"
                          ? "agent-ui-blocks-angular"
                          : "agent-ui-angular"
                      }/pages/${entry.slug}.ts`
                    : framework === "solid"
                      ? `packages/${
                          component?.layer === "block" ? "agent-ui-blocks-solid" : "agent-ui-solid"
                        }/pages/${entry.slug}.tsx`
                      : framework === "vue"
                        ? `packages/${
                            component?.layer === "block" ? "agent-ui-blocks-vue" : "agent-ui-vue"
                          }/pages/${entry.slug}.ts`
                        : `pages/${entry.slug}.tsx`
                }
              />
            )}
          </div>
        </section>

        {doc ? (
          doc.sections.flatMap((section) => {
            const id = slugify(EN_HEADINGS[section.title] ?? section.title);
            const nodes: ReactNode[] = [
              <section className="doc__section" id={id} key={section.title}>
                <h2 className="doc__h2">{t(SECTION_KEYS[section.title] ?? section.title)}</h2>
                {renderSection(section)}
              </section>,
            ];

            if (section.title === "Usage" && examples.length > 0) {
              nodes.push(
                <section className="doc__section" id="examples" key="examples">
                  <h2 className="doc__h2">{t("examples")}</h2>
                  {examples.map((example) => (
                    <ExampleCard key={example.id} example={example} />
                  ))}
                </section>,
              );
            }

            return nodes;
          })
        ) : (
          <p className="doc-pending">{t("loadingDocs")}</p>
        )}

        {related.length > 0 && (
          <section className="doc__section" id="related">
            <h2 className="doc__h2">{t("related")}</h2>
            <div className="grid related-cards">
              {related.map((item) => (
                <LibraryCard key={item.slug} item={item} onNavigate={onNavigate} preview={false} />
              ))}
            </div>
          </section>
        )}

        <footer className="doc__footer">
          <span>{t("footer", { components: COMPONENT_COUNT, groups: GROUP_COUNT })}</span>
          <span>React 19</span>
        </footer>
      </article>
    </div>
  );
}

function SourceView({
  text,
  loading,
  filename,
}: {
  text: string | null;
  loading: boolean;
  filename: string;
}): ReactNode {
  const { t } = useTranslation("docs");
  if (loading) return <p className="doc-pending">{t("loadingSource")}</p>;
  if (!text) return <p className="doc-pending">{t("sourceMissing")}</p>;
  return <CodeBlock code={text} language="tsx" filename={filename} />;
}

function renderSection(section: DocSection): ReactNode {
  if (section.groups?.length) return <DocGroups groups={section.groups} />;
  const { title } = section;
  const body = section.body ?? "";
  if (title === "Usage") {
    const code = body.match(USAGE_BLOCK)?.[1];
    return code ? <CodeBlock code={code} filename="example.tsx" /> : <DocProse body={body} />;
  }
  if (title === "Props") return <PropsTable body={body} />;
  if (title === "Keyboard") return <KeyboardTable body={body} />;
  return <DocProse body={body} />;
}

export function MissingPage({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate: (href: string) => void;
}) {
  const { t } = useTranslation("docs");
  return (
    <div className="doc">
      <article className="doc__article">
        <h1 className="doc__title">{t("missing")}</h1>
        <p className="doc__lead">{t("missingLead", { slug })}</p>
        <p className="doc__p">
          <DocLink href="/components" onNavigate={onNavigate} className="doc__link">
            {t("back")}
          </DocLink>
        </p>
      </article>
    </div>
  );
}
