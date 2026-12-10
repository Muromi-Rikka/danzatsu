import { useEffect, useRef, useState, type RefObject } from "react";
import { useTranslation } from "react-i18next";
import { DESIGN_SYSTEM_ENTRY, designSystemPagesFor } from "./design-system";
import { DocLink } from "./docs-ui";
import { GUIDES_ENTRY, guidePagesFor } from "./guides";
import { useLocale } from "./i18n/provider";
import { GROUPS, groupLabel } from "./nav";
import { libraryFor, matchesLibraryQuery, type LibraryItem } from "./site/data";
import { Logo, PanelLeftCloseIcon } from "./site/icons";
import {
  CHEVRON_RIGHT_ICON,
  DESIGN_SYSTEM_ICON,
  DOCS_ICON,
  GROUP_ICONS,
  LIBRARY_ICON,
  NavIcon,
  SEARCH_ICON,
} from "./site/nav-icons";

const SECTION_STATE_KEY = "nav-section-open";

function readSectionState(): Record<string, boolean> {
  try {
    const raw = sessionStorage.getItem(SECTION_STATE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const state: Record<string, boolean> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === "boolean") state[key] = value;
    }
    return state;
  } catch {
    return {};
  }
}

function writeSectionState(state: Record<string, boolean>): void {
  try {
    sessionStorage.setItem(SECTION_STATE_KEY, JSON.stringify(state));
  } catch {
    // 折叠记忆是尽力而为；本次会话内仍按内存状态工作。
  }
}

export function Sidebar({
  onNavigate,
  query,
  onQuery,
  currentSlug,
  currentHref,
  onCollapse,
  searchRef,
  open,
}: {
  onNavigate: (href: string) => void;
  query: string;
  onQuery: (query: string) => void;
  currentSlug: string | null;
  currentHref: string;
  onCollapse: () => void;
  searchRef: RefObject<HTMLInputElement | null>;
  open?: boolean;
}) {
  const { t } = useTranslation();
  const { locale, href } = useLocale();
  const [resultsOpen, setResultsOpen] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const [sectionOpen, setSectionOpen] = useState<Record<string, boolean>>(readSectionState);
  const normalized = query.trim().toLowerCase();
  const searching = normalized.length > 0;
  const library = libraryFor(locale);
  const pages = designSystemPagesFor(locale);
  const guides = guidePagesFor(locale);
  const docsActive = currentHref === GUIDES_ENTRY || currentHref.startsWith(`${GUIDES_ENTRY}/`);
  const designSystemActive =
    currentHref === DESIGN_SYSTEM_ENTRY || currentHref.startsWith(`${DESIGN_SYSTEM_ENTRY}/`);
  const sectionIsOpen = (id: string, fallback: boolean) => sectionOpen[id] ?? fallback;
  const toggleSection = (id: string, current: boolean) => {
    const next = { ...sectionOpen, [id]: !current };
    setSectionOpen(next);
    writeSectionState(next);
  };
  const designSystemOpen = sectionIsOpen("design-system", designSystemActive);
  const docsOpen = sectionIsOpen("docs", docsActive);

  const matched = (item: LibraryItem) => matchesLibraryQuery(locale, item, normalized);
  const results = library.filter(matched).slice(0, 8);
  const groups = GROUPS.map((group) => ({
    group,
    items: library.filter((item) => item.groupId === group.id && matched(item)),
  })).filter((entry) => entry.items.length > 0);

  useEffect(() => {
    if (!resultsOpen) return;
    const onPointer = (event: MouseEvent) => {
      if (event.target instanceof Node && !boxRef.current?.contains(event.target)) {
        setResultsOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, [resultsOpen]);

  const go = (path: string) => {
    setResultsOpen(false);
    setActive(0);
    onNavigate(href(path));
  };

  return (
    <aside className="sidebar" id="doc-nav" data-open={open ? "" : undefined}>
      <div className="sidebar__head">
        <DocLink href="/" onNavigate={onNavigate} className="logo" ariaLabel={t("home")}>
          <Logo />
          <span className="logo__name">Danzatsu</span>
        </DocLink>
        <button
          type="button"
          className="icon-btn sidebar__collapse"
          aria-label={t("sidebar.hide")}
          onClick={onCollapse}
        >
          <PanelLeftCloseIcon size={15} />
        </button>
      </div>

      <div className="sidebar-search" ref={boxRef}>
        <div className="sidebar-search__field">
          <NavIcon icon={SEARCH_ICON} size={14} />
          <input
            ref={searchRef}
            type="text"
            value={query}
            role="combobox"
            aria-label={t("search.components")}
            aria-expanded={resultsOpen}
            aria-controls="sidebar-search-results"
            aria-autocomplete="list"
            placeholder={t("search.placeholder")}
            onChange={(event) => {
              setActive(0);
              onQuery(event.target.value);
              setResultsOpen(true);
            }}
            onFocus={() => setResultsOpen(true)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                onQuery("");
                setResultsOpen(false);
                event.stopPropagation();
                return;
              }
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setResultsOpen(true);
                setActive((index) => Math.min(index + 1, Math.max(results.length - 1, 0)));
                return;
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((index) => Math.max(index - 1, 0));
                return;
              }
              if (event.key === "Enter" && results[active]) {
                event.preventDefault();
                go(`/components/${results[active].slug}`);
              }
            }}
          />
          <span className="sidebar-search__keys" aria-hidden="true">
            <kbd>⌘</kbd>
            <kbd>K</kbd>
          </span>
        </div>

        {resultsOpen && (
          <div
            className="sidebar-search__results"
            id="sidebar-search-results"
            role="listbox"
            aria-label={t("search.results")}
          >
            {results.map((item, index) => (
              <button
                key={item.slug}
                type="button"
                role="option"
                aria-selected={index === active}
                className="sidebar-search__result"
                onMouseEnter={() => setActive(index)}
                onClick={() => go(`/components/${item.slug}`)}
              >
                <span className="sidebar-search__thumb" aria-hidden="true">
                  {item.title.slice(0, 1)}
                </span>
                <span className="sidebar-search__text">
                  {item.title}
                  <small>{item.groupLabel}</small>
                </span>
              </button>
            ))}
            {results.length === 0 && (
              <span className="sidebar-search__empty">{t("search.empty")}</span>
            )}
          </div>
        )}
      </div>

      <div className="sidebar__scroll">
        <nav className="sidebar__nav" aria-label={t("primary")}>
          <DocLink
            href="/components"
            onNavigate={onNavigate}
            className="nav-link"
            ariaCurrent={currentHref === "/components" ? "page" : undefined}
          >
            <NavIcon icon={LIBRARY_ICON} />
            <span className="nav-link__label">{t("sidebar.library")}</span>
            <span className="nav-link__count">{library.length}</span>
          </DocLink>
          {!normalized && (
            <>
              <div className="nav-row" data-active={docsActive ? "" : undefined}>
                <DocLink
                  href={GUIDES_ENTRY}
                  onNavigate={onNavigate}
                  className="nav-link"
                  ariaCurrent={currentHref === GUIDES_ENTRY ? "page" : undefined}
                >
                  <NavIcon icon={DOCS_ICON} />
                  <span className="nav-link__label">{t("sidebar.docs")}</span>
                </DocLink>
                <span className="section__count">{guides.length}</span>
                <button
                  type="button"
                  className="section__toggle"
                  aria-expanded={docsOpen}
                  aria-controls="sidebar-docs"
                  aria-label={
                    docsOpen
                      ? t("sidebar.collapse", { title: t("sidebar.docs") })
                      : t("sidebar.expand", { title: t("sidebar.docs") })
                  }
                  onClick={() => toggleSection("docs", docsOpen)}
                >
                  <NavIcon icon={CHEVRON_RIGHT_ICON} size={12} />
                </button>
              </div>
              <div className="subnav" id="sidebar-docs" data-open={docsOpen ? "true" : "false"}>
                <div className="subnav__inner">
                  {guides.map((page) => (
                    <DocLink
                      key={page.key}
                      href={page.path}
                      onNavigate={onNavigate}
                      className="nav-link"
                      ariaCurrent={currentHref === page.path ? "page" : undefined}
                    >
                      <span className="nav-link__label">{page.title}</span>
                    </DocLink>
                  ))}
                </div>
              </div>
              <div className="nav-row" data-active={designSystemActive ? "" : undefined}>
                <DocLink
                  href={DESIGN_SYSTEM_ENTRY}
                  onNavigate={onNavigate}
                  className="nav-link"
                  ariaCurrent={currentHref === DESIGN_SYSTEM_ENTRY ? "page" : undefined}
                >
                  <NavIcon icon={DESIGN_SYSTEM_ICON} />
                  <span className="nav-link__label">{t("sidebar.designSystem")}</span>
                </DocLink>
                <span className="section__count">{pages.length}</span>
                <button
                  type="button"
                  className="section__toggle"
                  aria-expanded={designSystemOpen}
                  aria-controls="sidebar-design-system"
                  aria-label={
                    designSystemOpen
                      ? t("sidebar.collapse", { title: t("sidebar.designSystem") })
                      : t("sidebar.expand", { title: t("sidebar.designSystem") })
                  }
                  onClick={() => toggleSection("design-system", designSystemOpen)}
                >
                  <NavIcon icon={CHEVRON_RIGHT_ICON} size={12} />
                </button>
              </div>
              <div
                className="subnav"
                id="sidebar-design-system"
                data-open={designSystemOpen ? "true" : "false"}
              >
                <div className="subnav__inner">
                  {pages.map((page) => (
                    <DocLink
                      key={page.key}
                      href={page.path}
                      onNavigate={onNavigate}
                      className="nav-link"
                      ariaCurrent={currentHref === page.path ? "page" : undefined}
                    >
                      <span className="nav-link__label">{page.title}</span>
                    </DocLink>
                  ))}
                </div>
              </div>
            </>
          )}
        </nav>

        <div className="sidebar__groups">
          {groups.map(({ group, items }) => {
            const expanded = searching || sectionIsOpen(group.id, true);
            const subnavId = `sidebar-${group.id}`;
            return (
              <section className="sidebar__group" key={group.id}>
                <div className="section__head">
                  <DocLink
                    href={`/components?group=${group.id}`}
                    onNavigate={onNavigate}
                    className="section__label"
                  >
                    <NavIcon icon={GROUP_ICONS[group.id]} />
                    <span className="section__label-text">{groupLabel(group, locale)}</span>
                  </DocLink>
                  <span className="section__count">{items.length}</span>
                  {!searching && (
                    <button
                      type="button"
                      className="section__toggle"
                      aria-expanded={expanded}
                      aria-controls={subnavId}
                      aria-label={
                        expanded
                          ? t("sidebar.collapse", { title: groupLabel(group, locale) })
                          : t("sidebar.expand", { title: groupLabel(group, locale) })
                      }
                      onClick={() => toggleSection(group.id, expanded)}
                    >
                      <NavIcon icon={CHEVRON_RIGHT_ICON} size={12} />
                    </button>
                  )}
                </div>
                <div className="subnav" id={subnavId} data-open={expanded ? "true" : "false"}>
                  <div className="subnav__inner">
                    {items.map((item) => (
                      <DocLink
                        key={item.slug}
                        href={`/components/${item.slug}`}
                        onNavigate={onNavigate}
                        className="nav-link"
                        ariaCurrent={currentSlug === item.slug ? "page" : undefined}
                      >
                        <span className="nav-link__label">{item.title}</span>
                      </DocLink>
                    ))}
                  </div>
                </div>
              </section>
            );
          })}
          {normalized && groups.length === 0 && (
            <p className="sidebar-search__empty">{t("search.empty")}</p>
          )}
        </div>
      </div>
    </aside>
  );
}
