import { createElement, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { DocLink } from "./docs-ui";
import type {
  DesignSystemPage as DesignSystemPageData,
  DesignSystemPreview,
  DesignSystemRow,
} from "./design-system";
import * as SiteIcons from "./site/icons";

const vars = (values: Record<string, string>) => values;

function Preview({ preview }: { preview: DesignSystemPreview }) {
  switch (preview.type) {
    case "chip":
      return (
        <span
          className="dsx-chip"
          data-kind={preview.kind}
          style={vars({
            "--l": preview.light,
            "--d": preview.dark,
            "--sl": preview.surfaceLight,
            "--sd": preview.surfaceDark,
          })}
        >
          Aa
        </span>
      );
    case "corner":
      return <span className="dsx-corner" style={{ borderTopLeftRadius: preview.radius }} />;
    case "lift":
      return (
        <span
          className="dsx-lift"
          style={vars({
            "--l": preview.light,
            "--d": preview.dark,
            "--sl": preview.surfaceLight,
            "--sd": preview.surfaceDark,
          })}
        />
      );
    case "type":
      return (
        <span
          className={preview.mono ? "dsx-type dsx-type--mono" : "dsx-type"}
          style={{ fontFamily: preview.family, fontSize: preview.size }}
        >
          {preview.text}
        </span>
      );
    case "space":
      return <span className="dsx-space" style={{ width: `${preview.width}px` }} />;
    case "ring":
      return <span className="dsx-ring" />;
    case "stack":
      return (
        <span className="dsx-stack" data-depth={preview.depth}>
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
      );
  }
}

function Row({ row }: { row: DesignSystemRow }) {
  const paired = row.light !== undefined && row.light !== "";
  return (
    <div className="dsx-row">
      <div className="dsx-row__preview">
        <Preview preview={row.preview} />
      </div>
      <div className="dsx-row__name">
        {row.name}
        {row.token ? <code>{row.token}</code> : null}
        {row.note ? <span className="dsx-row__sub">{row.note}</span> : null}
      </div>
      {paired ? (
        <code className="dsx-row__value">
          <span className="dsx-l" title={row.light}>
            {row.light}
          </span>
          <span className="dsx-d" title={row.dark}>
            {row.dark}
          </span>
        </code>
      ) : row.value ? (
        <code className="dsx-row__value" title={row.value}>
          {row.value}
        </code>
      ) : null}
    </div>
  );
}

type SiteIcon = ComponentType<{ size?: number; className?: string }>;

const ICONS: Record<string, SiteIcon | undefined> = SiteIcons;

// The tile art reads the live tokens, so the overview cannot drift from the
// pages it links to. Values the gallery needs are design-system tokens.
const PALETTE = ["--dz-blue", "--dz-green", "--dz-amber", "--dz-red", "--dz-purple"];
const ART_ICONS = ["SearchIcon", "GridIcon", "CodeIcon", "PackageIcon"];
const RADIUS = ["sm", "", "lg"];
const SPACE_STEPS = [30, 22, 14, 6];

export function CardArt({ kind }: { kind: string }) {
  switch (kind) {
    case "colors":
      return (
        <span className="dsx-art-colors">
          {PALETTE.map((token) => (
            <span key={token} style={{ background: `var(${token})` }} />
          ))}
        </span>
      );
    case "typography":
      return (
        <span className="dsx-art-type">
          <span>Ag</span>
          <span>0x</span>
        </span>
      );
    case "radius":
      return (
        <span className="dsx-art-radius">
          {RADIUS.map((size) => (
            <span
              key={size || "base"}
              style={{ borderTopLeftRadius: `var(--dz-radius${size ? `-${size}` : ""})` }}
            />
          ))}
        </span>
      );
    case "shadows":
      return (
        <span className="dsx-art-shadows">
          <span style={{ boxShadow: "var(--dz-shadow-card)" }} />
          <span style={{ boxShadow: "var(--dz-shadow-popover)" }} />
        </span>
      );
    case "spacing":
      return (
        <span className="dsx-art-space">
          {SPACE_STEPS.map((width) => (
            <span key={width} style={{ width }} />
          ))}
        </span>
      );
    case "motion":
      return (
        <svg className="dsx-curve" viewBox="0 0 40 40">
          <path className="dsx-curve__axis" d="M2 8V36H38" />
          <path className="dsx-curve__line" d="M2 36C9.9 8 15 8 38 8" />
        </svg>
      );
    case "focus":
      return <span className="dsx-ring dsx-ring--art" />;
    case "layers":
      return (
        <span className="dsx-stack dsx-stack--art" data-depth="4">
          <i />
          <i />
          <i />
        </span>
      );
    case "iconography":
      return (
        <span className="dsx-art-icons">
          {ART_ICONS.map((name) => {
            const Icon = ICONS[name];
            return Icon ? <Icon key={name} size={18} /> : null;
          })}
        </span>
      );
    default:
      return null;
  }
}

export function DesignSystemPage({
  page,
  onNavigate,
}: {
  page: DesignSystemPageData;
  onNavigate: (href: string) => void;
}) {
  return (
    <div className="dsx">
      <header className="dsx__head">
        <h1 className="dsx__title">{page.title}</h1>
        {page.lead ? <p className="dsx__lead">{page.lead}</p> : null}
      </header>

      {page.data.cards ? (
        <div className="dsx-cards">
          {page.data.cards.map((card) => (
            <DocLink key={card.key} className="dsx-card" href={card.path} onNavigate={onNavigate}>
              <div className="dsx-card__art" aria-hidden="true">
                <CardArt kind={card.key} />
              </div>
              <span className="dsx-card__name">
                {card.title}
                <span>{card.count}</span>
              </span>
            </DocLink>
          ))}
        </div>
      ) : null}

      {(page.data.sections ?? []).map((section) => (
        <section className="dsx-spec" key={section.heading ?? "section"}>
          {section.heading ? <h2 className="dsx-spec__title">{section.heading}</h2> : null}
          {section.note ? <p className="dsx-spec__note">{section.note}</p> : null}
          <div className="dsx-spec__list">
            {(section.rows ?? []).map((row) => (
              <Row key={`${row.name}-${row.token ?? ""}`} row={row} />
            ))}
            {page.data.icons ? (
              <div className="dsx-icons">
                {page.data.icons.map((icon) => {
                  const Icon = ICONS[icon.name];
                  return (
                    <span className="dsx-icon" title={icon.title} key={icon.name}>
                      {Icon ? createElement(Icon) : null}
                      <span>{icon.title}</span>
                    </span>
                  );
                })}
              </div>
            ) : null}
          </div>
        </section>
      ))}
    </div>
  );
}

export function MissingDesignSystemPage({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate: (href: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="doc">
      <article className="doc__article">
        <h1 className="doc__title">{t("designSystem.missing")}</h1>
        <p className="doc__lead">{t("designSystem.missingLead", { slug })}</p>
        <p className="doc__p">
          <DocLink href="/design-system" onNavigate={onNavigate} className="doc__link">
            {t("designSystem.back")}
          </DocLink>
        </p>
      </article>
    </div>
  );
}
