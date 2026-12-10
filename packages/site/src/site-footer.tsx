import { useTranslation } from "react-i18next";
import { DocLink } from "./docs-ui";
import { useLocale } from "./i18n/provider";
import { COMPONENT_COUNT, footerColumns } from "./site/data";
import { Logo } from "./site/icons";

export function SiteFooter({ onNavigate }: { onNavigate: (href: string) => void }) {
  const { t } = useTranslation();
  const { locale } = useLocale();

  return (
    <footer className="footer">
      <div className="footer__top">
        <div className="footer__brand">
          <DocLink href="/" onNavigate={onNavigate} className="logo footer__logo">
            <Logo />
            <span className="logo__name">Danzatsu</span>
          </DocLink>
          <p>{t("footer.tagline")}</p>
        </div>

        <div className="footer__cols">
          {footerColumns(locale).map((column) => (
            <nav className="footer__col" key={column.heading} aria-label={column.heading}>
              <span className="footer__heading">{column.heading}</span>
              {column.links.map((link) => {
                if (!link.href) {
                  return (
                    <span className="footer__btn footer__text" key={link.label}>
                      {link.label}
                    </span>
                  );
                }
                if (link.external) {
                  return (
                    <a key={link.label} href={link.href} target="_blank" rel="noreferrer">
                      {link.label}
                    </a>
                  );
                }
                return (
                  <DocLink key={link.label} href={link.href} onNavigate={onNavigate}>
                    {link.label}
                  </DocLink>
                );
              })}
            </nav>
          ))}
        </div>
      </div>

      <div className="footer__credit">{t("footer.credit", { count: COMPONENT_COUNT })}</div>
    </footer>
  );
}
