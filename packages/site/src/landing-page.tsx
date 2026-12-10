import { useState } from "react";
import { useTranslation } from "react-i18next";
import { designSystemPagesFor } from "./design-system";
import { CardArt } from "./design-system-page";
import { DocLink } from "./docs-ui";
import { useLocale } from "./i18n/provider";
import { LibraryCard } from "./library-card";
import { GROUPS, groupLabel, type GroupId } from "./nav";
import { HeroShow } from "./site/landing/hero-show";
import { COMPONENT_COUNT, libraryFor } from "./site/data";

const HERO_LEFT = "response-stream";
const HERO_RIGHT = "agent-tree";
const CARD_COUNT = 6;
const SHOWCASE = new Set(["colors", "typography", "motion"]);

export function LandingPage({ onNavigate }: { onNavigate: (href: string) => void }) {
  const { t } = useTranslation();
  const { locale } = useLocale();
  const [activeGroup, setActiveGroup] = useState<GroupId>("run");

  const library = libraryFor(locale);
  const group = GROUPS.find((entry) => entry.id === activeGroup) ?? GROUPS[0];
  const items = library.filter((item) => item.groupId === group.id).slice(0, CARD_COUNT);
  const showcase = designSystemPagesFor(locale).filter((page) => SHOWCASE.has(page.key));

  return (
    <main className="lp-main" id="content">
      <section className="lp-hero2">
        <div className="lp-hero2__copy">
          <DocLink href="/components" onNavigate={onNavigate} className="lp-hero2__eyebrow">
            <span className="lp-hero2__new">{t("homePage.count", { count: library.length })}</span>
            <span>
              {t("homePage.inGroups")}{" "}
              <span className="lp-hero2__more">{t("groupsCount", { count: GROUPS.length })}</span>
            </span>
            <span aria-hidden="true">→</span>
          </DocLink>
          <h1 className="lp-hero2__title">{t("homePage.title")}</h1>
          <p className="lp-hero2__sub">{t("homePage.sub", { count: COMPONENT_COUNT })}</p>
          <div className="lp-hero__ctas">
            <DocLink
              href="/components"
              onNavigate={onNavigate}
              className="btn btn--primary lp-btn lp-btn--lg"
            >
              {t("homePage.browse")}
            </DocLink>
            <DocLink
              href="/design-system"
              onNavigate={onNavigate}
              className="btn btn--secondary lp-btn lp-btn--lg"
            >
              {t("homePage.designSystem")}
            </DocLink>
          </div>
          <HeroShow slug={HERO_LEFT} side="left" />
          <HeroShow slug={HERO_RIGHT} />
        </div>
      </section>

      <section className="lp-section lp-section--library">
        <h2 className="lp-lead">
          {t("homePage.lead1")}
          <br />
          {t("homePage.lead2")}
        </h2>
        <div className="lp-tabs" role="tablist" aria-label={t("homePage.filter")}>
          {GROUPS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={entry.id === activeGroup}
              className="lp-tab"
              onClick={() => setActiveGroup(entry.id)}
            >
              {groupLabel(entry, locale)}
            </button>
          ))}
        </div>
        <div className="grid lp-grid lp-grid--fit" role="tabpanel">
          {items.map((item) => (
            <LibraryCard key={item.slug} item={item} onNavigate={onNavigate} showGroup={false} />
          ))}
        </div>
        <div className="lp-more lp-more--lg">
          <DocLink
            href="/components"
            onNavigate={onNavigate}
            className="btn btn--secondary lp-btn lp-btn--lg"
          >
            {t("homePage.explore")}
          </DocLink>
        </div>
      </section>

      <section className="lp-section">
        <div className="lp-intro">
          <h2 className="lp-lead">{t("homePage.tokens")}</h2>
          <p className="lp-hero2__sub">{t("homePage.tokensSub")}</p>
        </div>
        <div className="dsx-cards">
          {showcase.map((page) => (
            <DocLink key={page.key} className="dsx-card" href={page.path} onNavigate={onNavigate}>
              <div className="dsx-card__art" aria-hidden="true">
                <CardArt kind={page.key} />
              </div>
              <span className="dsx-card__name">{page.title}</span>
            </DocLink>
          ))}
        </div>
        <div className="lp-more lp-more--lg">
          <DocLink
            href="/design-system"
            onNavigate={onNavigate}
            className="btn btn--secondary lp-btn lp-btn--lg"
          >
            {t("homePage.openDesignSystem")}
          </DocLink>
        </div>
      </section>
    </main>
  );
}
