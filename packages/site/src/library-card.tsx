import { createElement, Suspense, useEffect, useRef, useState, type MouseEvent } from "react";
import { useTranslation } from "react-i18next";
import { CopyButton, DocLink } from "./docs-ui";
import { demoFor } from "./demos";
import { useLocale } from "./i18n/provider";
import { BookmarkIcon } from "./site/icons";
import { importLine, type LibraryItem } from "./site/data";

const PREVIEW_WIDTH = 760;
const PRIMITIVE_PREVIEW_WIDTH = 420;
const PREVIEW_PADDING = 14;
const MIN_PRIMITIVE_SCALE = 0.7;
const SAVED_KEY = "saved-components";

function readSaved(): string[] {
  try {
    const raw = localStorage.getItem(SAVED_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is string => typeof entry === "string")
      : [];
  } catch {
    return [];
  }
}

function writeSaved(slugs: string[]): void {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(slugs));
  } catch {
    // Saving is best-effort; the button still reflects this session.
  }
}

export function LibraryCard({
  item,
  onNavigate,
  preview = true,
  showGroup = true,
}: {
  item: LibraryItem;
  onNavigate: (href: string) => void;
  preview?: boolean;
  showGroup?: boolean;
}) {
  const { t } = useTranslation();
  const { href: localize } = useLocale();
  const stageRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [align, setAlign] = useState<"center" | "top">("center");
  const [mounted, setMounted] = useState(false);
  const [saved, setSaved] = useState(() => readSaved().includes(item.slug));
  const demo = demoFor(item.slug);

  const toggleSaved = () => {
    const current = readSaved();
    const next = saved ? current.filter((slug) => slug !== item.slug) : [...current, item.slug];
    writeSaved(next);
    setSaved(next.includes(item.slug));
  };

  useEffect(() => {
    if (!preview) return;
    const stage = stageRef.current;
    const box = previewRef.current;
    if (!stage || !box) return;

    const measure = () => {
      if (item.layer === "block") {
        setScale(stage.clientWidth / PREVIEW_WIDTH);
        return;
      }

      const content = box.firstElementChild;
      const contentHeight = content instanceof HTMLElement ? content.offsetHeight : 0;
      const widthFit = (stage.clientWidth - PREVIEW_PADDING * 2) / PRIMITIVE_PREVIEW_WIDTH;
      const heightFit = contentHeight
        ? (stage.clientHeight - PREVIEW_PADDING * 2) / contentHeight
        : Number.POSITIVE_INFINITY;
      const next = Math.min(widthFit, Math.max(heightFit, MIN_PRIMITIVE_SCALE));

      setScale(next);
      setAlign(
        contentHeight * next > stage.clientHeight - PREVIEW_PADDING * 2 + 1 ? "top" : "center",
      );
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(box);
    return () => observer.disconnect();
  }, [preview, item.layer]);

  useEffect(() => {
    if (!preview) return;
    const stage = stageRef.current;
    if (!stage) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setMounted(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" },
    );
    observer.observe(stage);
    return () => observer.disconnect();
  }, [preview]);

  useEffect(() => {
    previewRef.current?.style.setProperty("--card-scale", String(scale));
  }, [scale]);

  const href = localize(`/components/${item.slug}`);

  const handleClick = (event: MouseEvent<HTMLElement>) => {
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
    if (event.target instanceof Element && event.target.closest("a,button")) return;
    onNavigate(href);
  };

  const handleAuxClick = (event: MouseEvent<HTMLElement>) => {
    if (event.button !== 1) return;
    if (event.target instanceof Element && event.target.closest("a,button")) return;
    event.preventDefault();
    window.open(href, "_blank", "noreferrer");
  };

  return (
    <article
      className={preview ? "card" : "card card--text"}
      onClick={handleClick}
      onAuxClick={handleAuxClick}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        if (event.target instanceof Element && event.target.closest("a,button")) return;
        event.preventDefault();
        onNavigate(href);
      }}
    >
      {preview && (
        <div className="card__stage" ref={stageRef}>
          <div
            className="card__preview"
            data-align={item.layer === "primitive" ? align : undefined}
            style={{
              width: item.layer === "primitive" ? PRIMITIVE_PREVIEW_WIDTH : PREVIEW_WIDTH,
            }}
            ref={previewRef}
            aria-hidden="true"
            inert
          >
            {mounted && demo ? <Suspense fallback={null}>{createElement(demo)}</Suspense> : null}
          </div>
          <button
            type="button"
            className="save-btn"
            aria-pressed={saved}
            aria-label={t("card.save", { title: item.title })}
            onClick={(event) => {
              event.stopPropagation();
              toggleSaved();
            }}
          >
            <BookmarkIcon size={13} />
          </button>
          {showGroup && (
            <div className="card__badges">
              <span className="card__badge">{item.groupLabel}</span>
            </div>
          )}
        </div>
      )}
      <div className="card__footer">
        <DocLink href={href} onNavigate={onNavigate} className="card__info">
          <h3 className="card__title">{item.title}</h3>
          <p className="card__desc">{item.description}</p>
        </DocLink>
        <div className="card__actions">
          <CopyButton
            text={importLine(item)}
            label={t("card.copyImport", { title: item.title })}
            className="icon-btn icon-btn--card"
            iconOnly
          />
        </div>
      </div>
    </article>
  );
}
