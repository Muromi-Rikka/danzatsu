import { Fragment, useEffect, useState, type MouseEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CodeBlock as AgentCodeBlock } from "@danzatsu/agent-ui-blocks/code-block";
import { useLocale } from "./i18n/provider";
import { CheckIcon, CopyIcon } from "./site/icons";

export type DocGroupItem = { name: string; detail?: string };
export type DocGroup = { key: string; items: DocGroupItem[] };
export type DocSection = { title: string; body?: string; groups?: DocGroup[] };
export type DocFile = {
  slug: string;
  related: string[];
  requirements: string[];
  sections: DocSection[];
};
export type DocIndexEntry = { slug: string; title: string; description: string };
export type DocEntry = DocFile & DocIndexEntry;

type DocLinkProps = {
  href: string;
  onNavigate: (href: string) => void;
  className?: string;
  ariaCurrent?: "page";
  ariaLabel?: string;
  children: ReactNode;
};

export function DocLink({
  href,
  onNavigate,
  className,
  ariaCurrent,
  ariaLabel,
  children,
}: DocLinkProps) {
  const { href: localize } = useLocale();
  const target = localize(href);

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    onNavigate(target);
  };

  return (
    <a
      href={target}
      className={className}
      aria-current={ariaCurrent}
      aria-label={ariaLabel}
      onClick={handleClick}
    >
      {children}
    </a>
  );
}

export function InlineText({ text }: { text: string }) {
  const segments = text
    .split(/(`[^`]*`)/g)
    .map((value, index) => ({ id: `${index}-${value}`, value }));

  return (
    <>
      {segments.map((segment) => {
        const { id, value } = segment;
        if (value.length >= 2 && value.startsWith("`") && value.endsWith("`")) {
          return <code key={id}>{value.slice(1, -1)}</code>;
        }
        return <Fragment key={id}>{value}</Fragment>;
      })}
    </>
  );
}

export function DocProse({ body }: { body: string }) {
  const blocks: ReactNode[] = [];
  let list: string[] = [];

  const flush = () => {
    if (list.length === 0) return;
    const items = list.map((value, index) => ({ id: `${index}-${value}`, value }));
    list = [];
    blocks.push(
      <ul className="doc__list" key={`list-${blocks.length}`}>
        {items.map((item) => (
          <li key={item.id}>
            <InlineText text={item.value} />
          </li>
        ))}
      </ul>,
    );
  };

  for (const raw of body.split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    if (line.startsWith("- ")) {
      list.push(line.slice(2).trim());
      continue;
    }
    flush();
    blocks.push(
      <p className="doc__p" key={`line-${blocks.length}`}>
        <InlineText text={line} />
      </p>,
    );
  }
  flush();

  return <>{blocks}</>;
}

export function DocGroups({ groups }: { groups: DocGroup[] }) {
  const { t } = useTranslation("docs");
  return (
    <div className="doc__groups">
      {groups.map((group) => {
        const hasDetail = group.items.some((item) => item.detail);
        return (
          <div className="doc__group" key={group.key}>
            <h3 className="doc__group-title">{t(`groups.${group.key}`)}</h3>
            {hasDetail ? (
              <dl className="doc__spec">
                {group.items.map((item) => (
                  <div className="doc__spec-row" key={`${item.name}:${item.detail ?? ""}`}>
                    <dt>
                      <code>{item.name}</code>
                    </dt>
                    <dd>{item.detail ?? ""}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <ul className="doc__chips">
                {group.items.map((item) => (
                  <li key={item.name}>
                    <code>{item.name}</code>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let cell = "";

  for (let index = 0; index < trimmed.length; index += 1) {
    const character = trimmed[index];
    if (character === "\\" && trimmed[index + 1] === "|") {
      cell += "|";
      index += 1;
    } else if (character === "|") {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += character;
    }
  }
  cells.push(cell.trim());
  return cells;
}

/** Prop descriptions sometimes carry raw pipes; keep them in the last column. */
function fourCells(cells: string[]): [string, string, string, string] {
  return [
    cells[0] ?? "",
    cells[1] ?? "",
    cells[2] ?? "",
    cells.length > 4 ? cells.slice(3).join(" | ") : (cells[3] ?? ""),
  ];
}

function stripTicks(value: string): string {
  return value.startsWith("`") && value.endsWith("`") ? value.slice(1, -1) : value;
}

function tableRows(body: string): string[][] {
  return body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("|"))
    .map(splitTableRow);
}

const SEPARATOR = /^:?-+:?$/;

export function PropsTable({ body }: { body: string }) {
  const parsed = tableRows(body);
  const header = parsed[0];
  if (!header) return <DocProse body={body} />;

  const rows = parsed
    .slice(1)
    .filter((cells) => !cells.every((cell) => SEPARATOR.test(cell)))
    .map((cells, index) => {
      const [name, type, defaultValue, description] = fourCells(cells);
      return {
        id: `${index}-${name}`,
        name: stripTicks(name),
        type: stripTicks(type),
        defaultValue: stripTicks(defaultValue),
        description,
      };
    });
  const [nameHeader, typeHeader, defaultHeader, descriptionHeader] = fourCells(header);

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">
              <InlineText text={nameHeader} />
            </th>
            <th scope="col">
              <InlineText text={typeHeader} />
            </th>
            <th scope="col">
              <InlineText text={defaultHeader} />
            </th>
            <th scope="col">
              <InlineText text={descriptionHeader} />
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>{row.name ? <code className="token">{row.name}</code> : "–"}</td>
              <td>{row.type ? <code className="token token--muted">{row.type}</code> : "–"}</td>
              <td>
                {row.defaultValue ? (
                  <code className="token token--muted">{row.defaultValue}</code>
                ) : (
                  "–"
                )}
              </td>
              <td>{row.description ? <InlineText text={row.description} /> : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function KeyboardTable({ body }: { body: string }) {
  const { t } = useTranslation("docs");
  const entries = body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .map((line) => line.slice(2));

  if (entries.length === 0 || entries.some((entry) => entry.indexOf(": ") === -1)) {
    return <DocProse body={body} />;
  }

  const rows = entries.map((entry, index) => {
    const at = entry.indexOf(": ");
    return {
      id: `${index}-${entry}`,
      keyText: entry.slice(0, at),
      action: entry.slice(at + 2),
    };
  });

  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            <th scope="col">{t("table.key")}</th>
            <th scope="col">{t("table.action")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td className="table__keys">
                <InlineText text={row.keyText} />
              </td>
              <td>
                <InlineText text={row.action} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function CopyButton({
  text,
  label: labelProp,
  className,
  iconOnly = false,
}: {
  text: string;
  label?: string;
  className?: string;
  iconOnly?: boolean;
}) {
  const { t } = useTranslation();
  const label = labelProp ?? t("copy.button");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    if (await copyText(text)) setCopied(true);
  };

  return (
    <button
      type="button"
      className={className ?? "doc-copy"}
      aria-label={iconOnly ? label : undefined}
      aria-live="polite"
      onClick={() => {
        void handleCopy();
      }}
    >
      {iconOnly ? (
        copied ? (
          <CheckIcon size={14} />
        ) : (
          <CopyIcon size={14} />
        )
      ) : copied ? (
        t("copy.done")
      ) : (
        label
      )}
    </button>
  );
}

/** Snippets longer than this start folded so a doc page stays scannable. */
const COLLAPSE_AFTER_LINES = 20;

/** Lines the block shows, matching CodeBlock's own trailing-newline handling. */
function lineCount(code: string): number {
  const text = code.endsWith("\n") ? code.slice(0, -1) : code;
  return text.split("\n").length;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function CodeBlock({
  code,
  language = "tsx",
  filename,
}: {
  code: string;
  language?: string;
  filename?: string;
}) {
  const { t } = useTranslation();
  const lines = lineCount(code);
  const collapsible = lines > COLLAPSE_AFTER_LINES;
  // Storing which snippet is unfolded collapses a fold from the previous page by itself.
  const [openCode, setOpenCode] = useState<string | null>(null);
  const expanded = openCode === code;

  return (
    <div className="doc-code">
      <div className="doc-code__frame" data-collapsed={collapsible && !expanded ? "" : undefined}>
        <AgentCodeBlock code={code} language={language} filename={filename} />
      </div>
      {collapsible && (
        <button
          type="button"
          className="doc-code__toggle"
          aria-expanded={expanded}
          onClick={() => setOpenCode(expanded ? null : code)}
        >
          {expanded ? t("code.showLess") : t("code.showAll", { count: lines })}
        </button>
      )}
    </div>
  );
}
