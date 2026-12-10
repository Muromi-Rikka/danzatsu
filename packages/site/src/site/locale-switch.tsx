import { useTranslation } from "react-i18next";
import { LOCALES, type Locale } from "../i18n";
import { useLocale } from "../i18n/provider";

const LABELS: Record<Locale, string> = { en: "EN", zh: "中文" };

export function LocaleSwitch() {
  const { locale, setLocale } = useLocale();
  const { t } = useTranslation();

  return (
    <div className="locale-switch" role="radiogroup" aria-label={t("language")}>
      {LOCALES.map((code) => (
        <button
          key={code}
          type="button"
          role="radio"
          aria-checked={locale === code}
          aria-label={code === "zh" ? t("switchToZh") : t("switchToEn")}
          className="locale-switch__option"
          tabIndex={locale === code ? 0 : -1}
          onClick={() => setLocale(code)}
        >
          {LABELS[code]}
        </button>
      ))}
    </div>
  );
}
