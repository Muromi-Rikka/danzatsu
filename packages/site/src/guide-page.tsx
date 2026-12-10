import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { CodeBlock, DocLink, slugify } from "./docs-ui";
import { useLocale } from "./i18n/provider";
import type { GuideBlock, GuidePageData } from "./guides";
import { GROUPS, groupLabel } from "./nav";
import { COMPONENT_COUNT, GROUP_COUNT, libraryFor } from "./site/data";

const INLINE = /(`[^`]*`|\[[^\]]+\]\(\/[^)]*\))/g;
const LINK = /^\[([^\]]+)\]\((\/[^)]*)\)$/;

function blockKey(block: GuideBlock): string {
  switch (block.kind) {
    case "p":
      return `p:${block.text}`;
    case "list":
      return `list:${block.items[0] ?? ""}`;
    case "code":
      return `code:${block.filename ?? ""}:${block.code.slice(0, 24)}`;
    case "table":
      return `table:${block.columns.join(",")}`;
    case "groups":
      return `groups:${block.columns.join(",")}`;
    case "links":
      return `links:${block.items[0]?.href ?? ""}`;
  }
}

function GuideText({ text, onNavigate }: { text: string; onNavigate: (href: string) => void }) {
  const expanded = text
    .replace(/{{components}}/g, String(COMPONENT_COUNT))
    .replace(/{{groups}}/g, String(GROUP_COUNT));
  const seen = new Map<string, number>();

  return (
    <>
      {expanded.split(INLINE).map((value) => {
        const count = (seen.get(value) ?? 0) + 1;
        seen.set(value, count);
        const key = `${count}:${value}`;
        if (value.length >= 2 && value.startsWith("`") && value.endsWith("`")) {
          return <code key={key}>{value.slice(1, -1)}</code>;
        }
        const link = value.match(LINK);
        if (link?.[1] && link[2]) {
          return (
            <DocLink key={key} href={link[2]} onNavigate={onNavigate}>
              {link[1]}
            </DocLink>
          );
        }
        return <Fragment key={key}>{value}</Fragment>;
      })}
    </>
  );
}

function GuideGroups({
  columns,
  onNavigate,
}: {
  columns: string[];
  onNavigate: (href: string) => void;
}) {
  const { locale } = useLocale();
  const items = libraryFor(locale);

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th>{columns[0]}</th>
            <th>{columns[1]}</th>
          </tr>
        </thead>
        <tbody>
          {GROUPS.map((group) => (
            <tr key={group.id}>
              <td>
                <DocLink
                  className="doc__link"
                  href={`/components?group=${group.id}`}
                  onNavigate={onNavigate}
                >
                  {groupLabel(group, locale)}
                </DocLink>
              </td>
              <td>{items.filter((item) => item.groupId === group.id).length}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GuideBlockView({
  block,
  onNavigate,
}: {
  block: GuideBlock;
  onNavigate: (href: string) => void;
}) {
  switch (block.kind) {
    case "p":
      return (
        <p className="doc__p">
          <GuideText text={block.text} onNavigate={onNavigate} />
        </p>
      );
    case "list":
      return (
        <ul className="doc__list">
          {block.items.map((item) => (
            <li key={item}>
              <GuideText text={item} onNavigate={onNavigate} />
            </li>
          ))}
        </ul>
      );
    case "code":
      return <CodeBlock code={block.code} language={block.language} filename={block.filename} />;
    case "table":
      return (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                {block.columns.map((column) => (
                  <th key={column}>{column}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row) => (
                <tr key={row.join("|")}>
                  {row.map((cell) => (
                    <td key={cell}>
                      <GuideText text={cell} onNavigate={onNavigate} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "groups":
      return <GuideGroups columns={block.columns} onNavigate={onNavigate} />;
    case "links":
      return (
        <ul className="doc__list">
          {block.items.map((item) => (
            <li key={item.href}>
              <DocLink className="doc__link" href={item.href} onNavigate={onNavigate}>
                {item.label}
              </DocLink>
              {item.detail ? <> – {item.detail}</> : null}
            </li>
          ))}
        </ul>
      );
    default:
      return null;
  }
}

export function GuidePage({
  page,
  onNavigate,
}: {
  page: GuidePageData;
  onNavigate: (href: string) => void;
}) {
  const { t } = useTranslation("docs");

  return (
    <div className="doc guide">
      <article className="doc__article">
        <nav className="breadcrumb" aria-label={t("breadcrumb")}>
          <DocLink href="/docs" onNavigate={onNavigate}>
            {t("docs")}
          </DocLink>
          {page.key !== "introduction" ? (
            <>
              <span aria-hidden="true">›</span>
              <span aria-current="page">{page.title}</span>
            </>
          ) : null}
        </nav>

        <header className="doc__header">
          <div>
            <h1 className="doc__title">{page.title}</h1>
            <p className="doc__lead">{page.lead}</p>
          </div>
        </header>

        {page.sections.map((section) => (
          <section className="doc__section" id={slugify(section.heading)} key={section.heading}>
            <h2 className="doc__h2">{section.heading}</h2>
            {section.blocks.map((block) => (
              <GuideBlockView block={block} key={blockKey(block)} onNavigate={onNavigate} />
            ))}
          </section>
        ))}
      </article>
    </div>
  );
}

export function MissingGuidePage({
  slug,
  onNavigate,
}: {
  slug: string;
  onNavigate: (href: string) => void;
}) {
  const { t } = useTranslation("docs");
  return (
    <div className="doc">
      <article className="doc__article">
        <h1 className="doc__title">{t("guideMissing")}</h1>
        <p className="doc__lead">{t("guideMissingLead", { slug })}</p>
        <p className="doc__p">
          <DocLink href="/docs" onNavigate={onNavigate} className="doc__link">
            {t("guideBack")}
          </DocLink>
        </p>
      </article>
    </div>
  );
}
