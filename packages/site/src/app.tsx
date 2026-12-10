import {
  createElement,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { AGENT_COMPONENTS } from "@danzatsu/agent-ui-core/manifest";
import { DESIGN_SYSTEM_ENTRY, designSystemPageAt } from "./design-system";
import { DesignSystemPage, MissingDesignSystemPage } from "./design-system-page";
import { GuidePage, MissingGuidePage } from "./guide-page";
import { GUIDES_ENTRY, guidePageAt } from "./guides";
import { DEMO_PAGES, exampleFor } from "./demos";
import { splitLocalePath, type Locale } from "./i18n";
import { useLocale } from "./i18n/provider";
import { LandingPage } from "./landing-page";
import { LibraryPage } from "./library-page";
import { LibraryShell } from "./library-shell";
import { GROUPS, groupForSlug, isGroupId, type GroupId } from "./nav";
import { DocPage, MissingPage } from "./doc-page";
import { docEntry } from "./site/data";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import { AngularPage } from "./angular-page";
import { SolidPage } from "./solid-page";
import { AngularExample } from "./example-angular";
import { SolidExample } from "./example-solid";
import { VueExample } from "./example-vue";
import { VuePage } from "./vue-page";
import { applyTheme, useTheme } from "./site/theme";

const SLUGS = new Set(AGENT_COMPONENTS.map((item) => item.slug));

type Route =
  | { name: "home" }
  | { name: "library"; group: GroupId | null }
  | { name: "redirect"; slug: string }
  | { name: "design-system"; page: string }
  | { name: "design-system-missing"; slug: string }
  | { name: "docs"; page: string }
  | { name: "docs-missing"; slug: string }
  | { name: "bare"; slug: string }
  | { name: "component"; slug: string }
  | { name: "missing"; slug: string };

function param(name: string): string | null {
  return new URLSearchParams(location.search).get(name);
}

function decodeSlug(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function routeFromLocation(locale: Locale): Route {
  const params = new URLSearchParams(location.search);
  const split = splitLocalePath(location.pathname);
  const path = split.path.replace(/\/+$/, "") || "/";

  if (params.get("bare") === "1") {
    return { name: "bare", slug: params.get("c") ?? AGENT_COMPONENTS[0]?.slug ?? "" };
  }

  if (path === "/design-system") return { name: "design-system", page: "overview" };

  const dsMatch = path.match(/^\/design-system\/([a-z0-9-]+)$/);
  if (dsMatch?.[1]) {
    const slug = dsMatch[1];
    return designSystemPageAt(slug, locale)
      ? { name: "design-system", page: slug }
      : { name: "design-system-missing", slug };
  }

  if (path === GUIDES_ENTRY) return { name: "docs", page: "introduction" };

  const docsMatch = path.match(/^\/docs\/([a-z0-9-]+)$/);
  if (docsMatch?.[1]) {
    const key = docsMatch[1];
    return guidePageAt(key, locale)
      ? { name: "docs", page: key }
      : { name: "docs-missing", slug: key };
  }

  if (path === "/components") {
    const group = params.get("group");
    return { name: "library", group: isGroupId(group) ? group : null };
  }

  const componentMatch = path.match(/^\/components\/([^/]+)$/);
  if (componentMatch?.[1]) {
    const slug = decodeSlug(componentMatch[1]);
    return SLUGS.has(slug) ? { name: "component", slug } : { name: "missing", slug };
  }

  const legacy = params.get("c");
  if (legacy) return { name: "redirect", slug: legacy };

  return { name: "home" };
}

export function App() {
  const { t } = useTranslation();
  const { locale, href } = useLocale();
  const [route, setRoute] = useState<Route>(() => routeFromLocation(locale));
  const { theme, setTheme } = useTheme();
  const bareWidth = Number(param("w")) || 0;
  const [width, setWidth] = useState(
    () => Number(param("w")) || (window.innerWidth <= 860 ? 0 : 760),
  );
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [collapsed, setCollapsedState] = useState(() => {
    try {
      return localStorage.getItem("nav-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const searchRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const setCollapsed = useCallback((value: boolean) => {
    setCollapsedState(value);
    try {
      localStorage.setItem("nav-collapsed", value ? "1" : "0");
    } catch {
      // Preference stays for this session.
    }
  }, []);

  useEffect(() => {
    const onDrawer = () => {
      setRoute(routeFromLocation(locale));
      setMenuOpen(false);
      scrollRef.current?.scrollTo({ top: 0 });
    };
    window.addEventListener("popstate", onDrawer);
    return () => window.removeEventListener("popstate", onDrawer);
  }, [locale]);

  useEffect(() => {
    if (route.name !== "redirect") return;
    location.replace(href(SLUGS.has(route.slug) ? `/components/${route.slug}` : "/components"));
  }, [route, href]);

  useEffect(() => {
    if (route.name !== "bare") return;
    const requested = param("theme");
    applyTheme(requested === "light" || requested === "dark" ? requested : theme);
  }, [route, theme]);

  useEffect(() => {
    const motion = param("motion") !== "off";
    document.documentElement.dataset.motion = motion ? "on" : "off";
  }, []);

  useEffect(() => {
    let title = t("titles.home");
    if (route.name === "library") title = t("titles.library");
    if (route.name === "design-system-missing") title = t("titles.missingPage");
    if (route.name === "docs-missing") title = t("titles.missingPage");
    if (route.name === "missing") title = t("titles.missingComponent");
    if (route.name === "component") {
      const entry = docEntry(route.slug, locale);
      title = entry ? t("titles.component", { title: entry.title }) : t("titles.library");
    }
    if (route.name === "docs") {
      const page = guidePageAt(route.page, locale);
      title =
        !page || page.key === "introduction"
          ? t("titles.docs")
          : t("titles.docsPage", { title: page.title });
    }
    if (route.name === "design-system") {
      const page = designSystemPageAt(route.page, locale);
      title =
        !page || page.key === "overview"
          ? t("titles.designSystem")
          : t("titles.designSystemPage", { title: page.title });
    }
    if (route.name !== "bare") document.title = title;
  }, [route, locale, t]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      const typing =
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable);

      if (
        (event.key === "k" && (event.metaKey || event.ctrlKey)) ||
        (event.key === "/" && !typing)
      ) {
        event.preventDefault();
        if (window.innerWidth <= 860) setMenuOpen(true);
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const navigate = useCallback(
    (target: string) => {
      const match = /^(?:\/zh)?\/components\/([a-z0-9-]+)$/.exec(target.split(/[?#]/)[0] ?? "");
      if (match?.[1] && SLUGS.has(match[1])) {
        location.assign(target);
        return;
      }
      history.pushState(null, "", target);
      setRoute(routeFromLocation(locale));
      setMenuOpen(false);
      scrollRef.current?.scrollTo({ top: 0 });
      window.scrollTo(0, 0);
    },
    [locale],
  );

  const navigateGroup = useCallback(
    (group: GroupId | null) => {
      const target = href(group ? `/components?group=${group}` : "/components");
      history.replaceState(null, "", target);
      setRoute({ name: "library", group });
      scrollRef.current?.scrollTo({ top: 0 });
    },
    [href],
  );

  if (route.name === "bare") {
    const exampleId = param("example");
    const fw = param("fw");
    const framework = fw === "angular" || fw === "solid" || fw === "vue" ? fw : "react";
    const Example =
      framework === "react" && exampleId ? exampleFor(route.slug, exampleId) : undefined;
    const Page = DEMO_PAGES.get(route.slug);
    return (
      <div className="gallery__stage gallery__stage--bare">
        <div
          className="gallery__frame"
          data-testid="vrt-stage"
          style={{ width: bareWidth ? `${bareWidth}px` : "100%" }}
        >
          {framework === "angular" ? (
            exampleId ? (
              <AngularExample slug={route.slug} id={exampleId} />
            ) : (
              <AngularPage slug={route.slug} />
            )
          ) : framework === "solid" ? (
            exampleId ? (
              <SolidExample slug={route.slug} id={exampleId} />
            ) : (
              <SolidPage slug={route.slug} />
            )
          ) : framework === "vue" ? (
            exampleId ? (
              <VueExample slug={route.slug} id={exampleId} />
            ) : (
              <VuePage slug={route.slug} />
            )
          ) : Example ? (
            <Suspense fallback={null}>{createElement(Example)}</Suspense>
          ) : Page && !exampleId ? (
            <Suspense fallback={null}>{createElement(Page)}</Suspense>
          ) : (
            <p className="gallery__pending">{t("bare.pending")}</p>
          )}
        </div>
      </div>
    );
  }

  if (route.name === "redirect") return null;

  if (route.name === "home") {
    return (
      <div className="site">
        <SiteHeader onNavigate={navigate} theme={theme} setTheme={setTheme} />
        <LandingPage onNavigate={navigate} />
        <SiteFooter onNavigate={navigate} />
      </div>
    );
  }

  let currentName = t("pageNames.components");
  let currentSlug: string | null = null;
  let currentHref = "/components";
  let content: ReactNode;

  if (route.name === "design-system") {
    const page = designSystemPageAt(route.page, locale);
    if (!page) {
      currentName = t("pageNames.pageNotFound");
      currentHref = DESIGN_SYSTEM_ENTRY;
      content = <MissingDesignSystemPage slug={route.page} onNavigate={navigate} />;
    } else {
      currentName = page.title;
      currentHref = page.path;
      currentSlug = null;
      content = <DesignSystemPage key={page.key} page={page} onNavigate={navigate} />;
    }
  } else if (route.name === "design-system-missing") {
    currentName = t("pageNames.pageNotFound");
    currentHref = `${DESIGN_SYSTEM_ENTRY}/${route.slug}`;
    content = <MissingDesignSystemPage slug={route.slug} onNavigate={navigate} />;
  } else if (route.name === "docs") {
    const page = guidePageAt(route.page, locale);
    if (!page) {
      currentName = t("pageNames.pageNotFound");
      currentHref = GUIDES_ENTRY;
      content = <MissingGuidePage slug={route.page} onNavigate={navigate} />;
    } else {
      currentName = page.title;
      currentHref = page.path;
      currentSlug = null;
      content = <GuidePage key={page.key} page={page} onNavigate={navigate} />;
    }
  } else if (route.name === "docs-missing") {
    currentName = t("pageNames.pageNotFound");
    currentHref = `${GUIDES_ENTRY}/${route.slug}`;
    content = <MissingGuidePage slug={route.slug} onNavigate={navigate} />;
  } else if (route.name === "missing") {
    currentName = t("pageNames.pageNotFound");
    currentHref = "/components";
    content = <MissingPage slug={route.slug} onNavigate={navigate} />;
  } else if (route.name === "component") {
    const entry = docEntry(route.slug, locale);
    if (!entry) {
      currentName = t("pageNames.pageNotFound");
      currentHref = "/components";
      content = <MissingPage slug={route.slug} onNavigate={navigate} />;
    } else {
      currentName = entry.title;
      currentHref = `/components/${route.slug}`;
      currentSlug = route.slug;
      content = (
        <DocPage
          key={entry.slug}
          entry={entry}
          demo={DEMO_PAGES.get(entry.slug)}
          group={groupForSlug(entry.slug) ?? GROUPS[0]}
          width={width}
          onWidthChange={setWidth}
          onNavigate={navigate}
          theme={theme}
          setTheme={setTheme}
        />
      );
    }
  } else if (route.name === "library") {
    content = (
      <LibraryPage
        group={route.group}
        onGroup={navigateGroup}
        query={query}
        onQuery={setQuery}
        onNavigate={navigate}
      />
    );
  }

  return (
    <LibraryShell
      navigate={navigate}
      query={query}
      onQuery={setQuery}
      menuOpen={menuOpen}
      setMenuOpen={setMenuOpen}
      collapsed={collapsed}
      setCollapsed={setCollapsed}
      currentName={currentName}
      currentSlug={currentSlug}
      currentHref={currentHref}
      theme={theme}
      setTheme={setTheme}
      searchRef={searchRef}
      scrollRef={scrollRef}
    >
      {content}
    </LibraryShell>
  );
}
