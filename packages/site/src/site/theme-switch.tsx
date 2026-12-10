import { useSyncExternalStore } from "react";
import { useTranslation } from "react-i18next";
import { MoonIcon, SunIcon } from "./icons";
import type { Theme } from "./theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";

function subscribe(onChange: () => void): () => void {
  const query = matchMedia(DARK_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/**
 * The pill with the sun and moon radios from the site top bars.
 * "System" stays available as the initial default; the switch always shows
 * whichever theme is currently on the document and writes an explicit choice.
 */
export function ThemeSwitch({
  theme,
  setTheme,
  className,
}: {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  className?: string;
}) {
  const { t } = useTranslation();
  const systemDark = useSyncExternalStore(
    subscribe,
    () => matchMedia(DARK_QUERY).matches,
    () => false,
  );
  const shown: "light" | "dark" = theme === "system" ? (systemDark ? "dark" : "light") : theme;

  return (
    <div
      className={className ?? "theme-switch theme-switch--top"}
      role="radiogroup"
      aria-label={t("themeSwitch.label")}
    >
      {(
        [
          { value: "light", label: t("themeSwitch.light"), Icon: SunIcon },
          { value: "dark", label: t("themeSwitch.dark"), Icon: MoonIcon },
        ] as const
      ).map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={shown === value}
          aria-label={label}
          className="icon-btn"
          tabIndex={shown === value ? 0 : -1}
          onClick={() => setTheme(value)}
        >
          <Icon size={15} />
        </button>
      ))}
    </div>
  );
}
