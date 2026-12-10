import { useEffect, useState } from "react";
import { App } from "../app";
import { initI18n, type Locale } from "../i18n";
import { LocaleProvider } from "../i18n/provider";

export default function SiteIsland({ locale }: { locale: Locale }) {
  const bare = new URLSearchParams(location.search).get("bare") === "1";
  const initialLocale: Locale = bare ? "en" : locale;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let live = true;
    void initI18n(initialLocale).finally(() => {
      if (live) setReady(true);
    });
    return () => {
      live = false;
    };
  }, [initialLocale]);

  if (!ready) return null;

  return (
    <LocaleProvider initialLocale={initialLocale}>
      <App />
    </LocaleProvider>
  );
}
