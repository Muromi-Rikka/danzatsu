import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { DocLink } from "./docs-ui";
import { useLocale } from "./i18n/provider";
import { LibraryCard } from "./library-card";
import { GridIcon } from "./site/icons";
import { GROUPS, groupLabel, type GroupId } from "./nav";
import { libraryFor, matchesLibraryQuery } from "./site/data";

/**
 * The component index with a tagline: a tagline
 * hero, a sticky row of pickers, then the flat card grid.
 */
export function LibraryPage({
  group,
  onGroup,
  query,
  onQuery,
  onNavigate,
}: {
  group: GroupId | null;
  onGroup: (group: GroupId | null) => void;
  query: string;
  onQuery: (query: string) => void;
  onNavigate: (href: string) => void;
}) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const normalized = query.trim().toLowerCase();
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const library = libraryFor(locale);

  useEffect(() => {
    if (!pickerOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (event.target instanceof Node && !pickerRef.current?.contains(event.target)) {
        setPickerOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPickerOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [pickerOpen]);

  const inGroup = library.filter((item) => group === null || item.groupId === group);
  const items = inGroup.filter((item) => matchesLibraryQuery(locale, item, normalized));

  const options = [
    { id: null as GroupId | null, label: t("libraryPage.all"), count: library.length },
    ...GROUPS.map((entry) => ({
      id: entry.id as GroupId | null,
      label: groupLabel(entry, locale),
      count: library.filter((item) => item.groupId === entry.id).length,
    })),
  ];

  const currentLabel = options.find((option) => option.id === group)?.label ?? t("libraryPage.all");

  return (
    <div className="library-page">
      <section className="hero">
        <h1 className="hero__title">{t("libraryPage.title")}</h1>
      </section>

      <nav className="lib-tabs" aria-label={t("libraryPage.sections")}>
        <div className="lib-tabs__row">
          <div className="lib-pickers">
            <div className="lib-picker" ref={pickerRef} data-open={pickerOpen || undefined}>
              <button
                type="button"
                className="lib-picker__trigger"
                aria-haspopup="true"
                aria-expanded={pickerOpen}
                onClick={() => setPickerOpen(!pickerOpen)}
              >
                <GridIcon size={14} />
                {t("libraryPage.section")}
                <span className="lib-picker__value">{currentLabel}</span>
                <span aria-hidden="true">▾</span>
              </button>
              {pickerOpen && (
                <div className="lib-picker__pop" role="menu" aria-label={t("libraryPage.pick")}>
                  {options.map((option) => (
                    <button
                      key={option.label}
                      type="button"
                      role="menuitemradio"
                      aria-checked={option.id === group}
                      className="lib-picker__option"
                      onClick={() => {
                        onGroup(option.id);
                        setPickerOpen(false);
                      }}
                    >
                      <span className="lib-picker__label">{option.label}</span>
                      <span className="lib-picker__count">{option.count}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            {normalized !== "" && (
              <button
                type="button"
                className="lib-new"
                onClick={() => onQuery("")}
                title={t("libraryPage.clearTitle")}
              >
                “{query.trim()}” · {t("libraryPage.clearSuffix")}
              </button>
            )}
          </div>
        </div>
      </nav>

      <section className="library" id="components" aria-label={currentLabel}>
        <div className="library__head">
          <h2 className="library__title">
            <DocLink href="/components" onNavigate={onNavigate}>
              {t("libraryPage.heading")}
            </DocLink>
            <span>{items.length}</span>
          </h2>
        </div>

        {items.length > 0 ? (
          <div className="grid lp-grid">
            {items.map((item) => (
              <LibraryCard
                key={item.slug}
                item={item}
                onNavigate={onNavigate}
                showGroup={group === null}
              />
            ))}
          </div>
        ) : (
          <div className="library__empty">
            <p>{t("libraryPage.empty", { query: query.trim() })}</p>
            <button type="button" className="btn btn--secondary" onClick={() => onQuery("")}>
              {t("libraryPage.clear")}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
