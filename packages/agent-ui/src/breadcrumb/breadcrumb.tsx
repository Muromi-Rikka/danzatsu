"use client";

import type { ComponentProps } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/breadcrumb/breadcrumb.css";

type SpanProps = Omit<ComponentProps<"span">, "className"> & {
  unstyled?: boolean;
  className?: string;
};
type ListProps = Omit<ComponentProps<"ol">, "className"> & {
  unstyled?: boolean;
  className?: string;
};
type ItemProps = Omit<ComponentProps<"li">, "className"> & {
  unstyled?: boolean;
  className?: string;
};
type LinkProps = Omit<ComponentProps<"a">, "className"> & {
  unstyled?: boolean;
  className?: string;
};

export interface BreadcrumbProps extends Omit<ComponentProps<"nav">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped breadcrumb: the trail of pages that leads to the current one.
 */
export function Breadcrumb({ unstyled = false, className, ...props }: BreadcrumbProps) {
  return (
    <nav
      aria-label="breadcrumb"
      {...props}
      className={unstyled ? className : cn("ui-breadcrumb", className)}
    />
  );
}

export function BreadcrumbList({ unstyled = false, className, ...props }: ListProps) {
  return <ol {...props} className={unstyled ? className : cn("ui-breadcrumb__list", className)} />;
}

export function BreadcrumbItem({ unstyled = false, className, ...props }: ItemProps) {
  return <li {...props} className={unstyled ? className : cn("ui-breadcrumb__item", className)} />;
}

export function BreadcrumbLink({ unstyled = false, className, children, ...props }: LinkProps) {
  return (
    <a {...props} className={unstyled ? className : cn("ui-breadcrumb__link", className)}>
      {children}
    </a>
  );
}

export function BreadcrumbPage({ unstyled = false, className, ...props }: SpanProps) {
  return (
    <span
      aria-disabled="true"
      aria-current="page"
      {...props}
      className={unstyled ? className : cn("ui-breadcrumb__page", className)}
    />
  );
}

export function BreadcrumbSeparator({
  children,
  unstyled = false,
  className,
  ...props
}: ItemProps) {
  return (
    <li
      role="presentation"
      aria-hidden="true"
      {...props}
      className={unstyled ? className : cn("ui-breadcrumb__separator", className)}
    >
      {children ?? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M9 18l6-6-6-6" />
        </svg>
      )}
    </li>
  );
}

export function BreadcrumbEllipsis({ children, unstyled = false, className, ...props }: SpanProps) {
  return (
    <span
      role="presentation"
      aria-hidden="true"
      {...props}
      className={unstyled ? className : cn("ui-breadcrumb__ellipsis", className)}
    >
      {children ?? "…"}
    </span>
  );
}
