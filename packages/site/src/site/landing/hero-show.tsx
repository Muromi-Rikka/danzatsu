import { createElement, Suspense } from "react";
import { useTranslation } from "react-i18next";
import { DEMO_PAGES } from "../../demos";

/**
 * The tilted live-component storyboards floating beside the hero copy, with a
 * selection frame drawn over them.
 */
export function HeroShow({ slug, side }: { slug: string; side?: "left" }) {
  const { t } = useTranslation();
  const Demo = DEMO_PAGES.get(slug);
  return (
    <div className="lp-show" data-side={side} inert aria-hidden="true">
      <div className="lp-show__stage">
        <div className="lp-show__main">
          <div className="lp-show__above">
            {Demo ? (
              <Suspense fallback={null}>
                <div className="lp-show__demo">{createElement(Demo)}</div>
              </Suspense>
            ) : null}
          </div>
          {Demo ? (
            <Suspense fallback={null}>
              <div className="lp-show__demo">{createElement(Demo)}</div>
            </Suspense>
          ) : null}
        </div>
        <div className="lp-show__marks">
          <div className="lp-show__select" data-shown="">
            <span className="lp-show__frame">
              <span className="lp-show__box" />
              <span className="lp-show__tag">
                <svg width="9" height="9" viewBox="0 0 9 9" fill="none" aria-hidden="true">
                  <rect x="0.5" y="0.5" width="8" height="8" rx="1.5" stroke="#fff" />
                </svg>
                {t("hero.component")}
              </span>
              <span className="lp-show__handle lp-show__handle--tl" />
              <span className="lp-show__handle lp-show__handle--tr" />
              <span className="lp-show__handle lp-show__handle--br" />
              <span className="lp-show__handle lp-show__handle--bl" />
            </span>
            <span className="lp-show__guide" />
            <span className="lp-show__badge lp-show__badge--red lp-show__badge--edge">0</span>
            <span className="lp-show__size">
              {t("hero.fill")} <b>320px</b>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
