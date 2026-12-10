import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { htmlLang, i18n, withLocale, type Locale } from "./index";

export type LocaleValue = {
  locale: Locale;
  setLocale: (next: Locale) => void;
  href: (path: string) => string;
};

const LocaleContext = createContext<LocaleValue | null>(null);

export function LocaleProvider({
  initialLocale,
  children,
}: {
  initialLocale: Locale;
  children: ReactNode;
}) {
  const [locale, setLocaleState] = useState(initialLocale);

  const setLocale = useCallback((next: Locale) => {
    try {
      localStorage.setItem("locale", next);
    } catch {
      // The switch still works for this page load.
    }
    void i18n.changeLanguage(next);
    history.replaceState(
      null,
      "",
      `${withLocale(location.pathname, next)}${location.search}${location.hash}`,
    );
    setLocaleState(next);
    document.documentElement.lang = htmlLang(next);
  }, []);

  const href = useCallback((path: string) => withLocale(path, locale), [locale]);

  const value = useMemo(() => ({ locale, setLocale, href }), [locale, setLocale, href]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleValue {
  const value = useContext(LocaleContext);
  if (!value) throw new Error("useLocale() outside LocaleProvider");
  return value;
}
