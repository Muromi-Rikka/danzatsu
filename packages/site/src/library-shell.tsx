import type { ReactNode, RefObject } from "react";
import { useTranslation } from "react-i18next";
import { Sidebar } from "./sidebar";
import { LocaleSwitch } from "./site/locale-switch";
import { MenuIcon, PanelLeftOpenIcon } from "./site/icons";
import { ThemeSwitch } from "./site/theme-switch";
import type { Theme } from "./site/theme";

export function LibraryShell({
  navigate,
  query,
  onQuery,
  menuOpen,
  setMenuOpen,
  collapsed,
  setCollapsed,
  currentName,
  currentSlug,
  currentHref,
  theme,
  setTheme,
  searchRef,
  scrollRef,
  children,
}: {
  navigate: (href: string) => void;
  query: string;
  onQuery: (query: string) => void;
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
  collapsed: boolean;
  setCollapsed: (collapsed: boolean) => void;
  currentName: string;
  currentSlug: string | null;
  currentHref: string;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  searchRef: RefObject<HTMLInputElement | null>;
  scrollRef: RefObject<HTMLDivElement | null>;
  children: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <>
      <a className="skip-link" href="#content">
        {t("skip")}
      </a>
      <div
        className="shell"
        data-collapsed={collapsed ? "" : undefined}
        data-menu={menuOpen ? "" : undefined}
      >
        <Sidebar
          onNavigate={navigate}
          query={query}
          onQuery={onQuery}
          currentSlug={currentSlug}
          currentHref={currentHref}
          onCollapse={() => setCollapsed(true)}
          searchRef={searchRef}
          open={menuOpen && !collapsed}
        />

        {menuOpen && (
          <div className="scrim" onClick={() => setMenuOpen(false)} role="presentation" />
        )}

        <div className="main-col" ref={scrollRef}>
          <main className="panel">
            <header className="topbar">
              <button
                type="button"
                className="icon-btn topbar__menu"
                aria-label={t("sidebar.open")}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(true)}
              >
                <MenuIcon size={16} />
              </button>
              {collapsed && (
                <button
                  type="button"
                  className="icon-btn topbar__expand"
                  aria-label={t("sidebar.show")}
                  onClick={() => setCollapsed(false)}
                >
                  <PanelLeftOpenIcon size={15} />
                </button>
              )}
              <span className="topbar__name">{currentName}</span>
              <div className="topbar__links">
                <LocaleSwitch />
                <ThemeSwitch theme={theme} setTheme={setTheme} />
              </div>
            </header>
            <div id="content" className="content content--doc">
              {children}
            </div>
          </main>
        </div>
      </div>
    </>
  );
}
