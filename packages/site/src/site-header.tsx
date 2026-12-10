import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { DocLink } from "./docs-ui";
import { useLocale } from "./i18n/provider";
import { COMPONENT_COUNT, DOCS_ENTRY, GROUP_COUNT, libraryFor } from "./site/data";
import {
  CheckIcon,
  ChevronDownIcon,
  Logo,
  MenuIcon,
  MonitorIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
} from "./site/icons";
import { LocaleSwitch } from "./site/locale-switch";
import { ThemeSwitch } from "./site/theme-switch";
import type { Theme } from "./site/theme";
import { GROUPS, groupLabel } from "./nav";

type SiteHeaderProps = {
  onNavigate: (href: string) => void;
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

const THEME_OPTIONS: { value: Theme; labelKey: string; Icon: typeof SunIcon }[] = [
  { value: "light", labelKey: "themes.light", Icon: SunIcon },
  { value: "dark", labelKey: "themes.dark", Icon: MoonIcon },
  { value: "system", labelKey: "themes.system", Icon: MonitorIcon },
];

function groupCount(id: string, locale: "en" | "zh"): number {
  return libraryFor(locale).filter((item) => item.groupId === id).length;
}

export function SiteHeader({ onNavigate, theme, setTheme }: SiteHeaderProps) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [componentsOpen, setComponentsOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const componentsRef = useRef<HTMLDivElement>(null);
  const mobileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!componentsOpen && !mobileOpen) return;

    const onPointer = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (componentsOpen && !componentsRef.current?.contains(target)) setComponentsOpen(false);
      if (mobileOpen && !mobileRef.current?.contains(target)) setMobileOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setComponentsOpen(false);
      setMobileOpen(false);
    };

    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [componentsOpen, mobileOpen]);

  const go = (href: string) => {
    setComponentsOpen(false);
    setMobileOpen(false);
    onNavigate(href);
  };

  return (
    <header className="lp-nav" data-scrolled={scrolled ? "" : undefined}>
      <a className="skip-link" href="#content">
        {t("skip")}
      </a>

      <div className="lp-nav__left">
        <DocLink href="/" onNavigate={go} className="logo lp-nav__logo">
          <Logo />
          <span className="logo__name">Danzatsu</span>
        </DocLink>

        <nav className="lp-nav__links lp-nav__desktop" aria-label={t("primary")}>
          <div className="lp-menu" ref={componentsRef}>
            <button
              type="button"
              className="lp-nav__link lp-menu__trigger"
              aria-haspopup="true"
              aria-expanded={componentsOpen}
              onClick={() => setComponentsOpen(!componentsOpen)}
            >
              {t("library")}
              <ChevronDownIcon size={13} />
            </button>
            {componentsOpen && (
              <div className="lp-menu__panel">
                <div className="lp-menu__card">
                  {[GROUPS.slice(0, 3), GROUPS.slice(3)].map((column, index) => (
                    <div className="lp-menu__col" key={column[0]?.id ?? `column-${index}`}>
                      <span className="lp-menu__label">
                        {index === 0 ? t("library") : t("more")}
                      </span>
                      {column.map((group) => (
                        <DocLink
                          key={group.id}
                          href={`/components?group=${group.id}`}
                          onNavigate={go}
                          className="lp-menu__item"
                        >
                          <strong>{groupLabel(group, locale)}</strong>
                          <span className="lp-menu__meta">
                            {t("componentsCount", { count: groupCount(group.id, locale) })}
                          </span>
                        </DocLink>
                      ))}
                    </div>
                  ))}
                </div>
                <div className="lp-menu__foot">
                  <span>{t("counts", { components: COMPONENT_COUNT, groups: GROUP_COUNT })}</span>
                  <DocLink href="/components" onNavigate={go}>
                    {t("allComponents")}
                  </DocLink>
                </div>
              </div>
            )}
          </div>
          <DocLink href={DOCS_ENTRY} onNavigate={go} className="lp-nav__link">
            {t("docs")}
          </DocLink>
        </nav>
      </div>

      <div className="lp-nav__right">
        <LocaleSwitch />
        <ThemeSwitch theme={theme} setTheme={setTheme} />
        <DocLink
          href="/components"
          onNavigate={go}
          className="btn btn--primary lp-nav__desktop lp-nav__browse"
        >
          {t("browseLibrary")}
        </DocLink>

        <div className="lp-mmenu" ref={mobileRef}>
          <button
            type="button"
            className="icon-btn lp-mmenu__trigger"
            aria-label={mobileOpen ? t("menu.close") : t("menu.open")}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            <MenuIcon size={16} />
          </button>
          {mobileOpen && (
            <div className="lp-mmenu__panel" role="menu" aria-label={t("menu.label")}>
              <span className="lp-mmenu__label">{t("library")}</span>
              <DocLink href="/components" onNavigate={go} className="lp-mmenu__item">
                <SearchIcon size={15} />
                {t("browseLibrary")}
                <span className="lp-menu__count">68</span>
              </DocLink>
              {GROUPS.map((group) => (
                <DocLink
                  key={group.id}
                  href={`/components?group=${group.id}`}
                  onNavigate={go}
                  className="lp-mmenu__item lp-mmenu__item--plain"
                >
                  {groupLabel(group, locale)}
                  <span className="lp-menu__count">{groupCount(group.id, locale)}</span>
                </DocLink>
              ))}
              <div className="lp-mmenu__sep" />
              <DocLink href={DOCS_ENTRY} onNavigate={go} className="lp-mmenu__item">
                {t("docs")}
              </DocLink>
              <div className="lp-mmenu__sep" />
              <span className="lp-mmenu__label">{t("theme")}</span>
              {THEME_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="lp-mmenu__item lp-mmenu__item--plain"
                  role="menuitemradio"
                  aria-checked={theme === option.value}
                  onClick={() => {
                    setTheme(option.value);
                    setMobileOpen(false);
                  }}
                >
                  <option.Icon size={15} />
                  {t(option.labelKey)}
                  {theme === option.value && <CheckIcon size={14} />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
