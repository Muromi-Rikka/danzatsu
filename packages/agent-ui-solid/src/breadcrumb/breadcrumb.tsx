"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/breadcrumb/breadcrumb.css";

type SpanProps = Omit<JSX.HTMLAttributes<HTMLSpanElement>, "class"> & {
  unstyled?: boolean;
  class?: string;
};
type ListProps = Omit<JSX.HTMLAttributes<HTMLOListElement>, "class"> & {
  unstyled?: boolean;
  class?: string;
};
type ItemProps = Omit<JSX.HTMLAttributes<HTMLLIElement>, "class"> & {
  unstyled?: boolean;
  class?: string;
};
type LinkProps = Omit<JSX.IntrinsicElements["a"], "class"> & {
  unstyled?: boolean;
  class?: string;
};

export interface BreadcrumbProps extends Omit<JSX.HTMLAttributes<HTMLElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped breadcrumb: the trail of pages that leads to the current one.
 */
export function Breadcrumb(props: BreadcrumbProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <nav
      aria-label="breadcrumb"
      {...rest}
      class={props.unstyled ? props.class : cn("ui-breadcrumb", props.class)}
    />
  );
}

export function BreadcrumbList(props: ListProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <ol {...rest} class={props.unstyled ? props.class : cn("ui-breadcrumb__list", props.class)} />
  );
}

export function BreadcrumbItem(props: ItemProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <li {...rest} class={props.unstyled ? props.class : cn("ui-breadcrumb__item", props.class)} />
  );
}

export function BreadcrumbLink(props: LinkProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <a {...rest} class={props.unstyled ? props.class : cn("ui-breadcrumb__link", props.class)}>
      {props.children}
    </a>
  );
}

export function BreadcrumbPage(props: SpanProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <span
      aria-disabled="true"
      aria-current="page"
      {...rest}
      class={props.unstyled ? props.class : cn("ui-breadcrumb__page", props.class)}
    />
  );
}

export function BreadcrumbSeparator(props: ItemProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "children");
  return (
    <li
      role="presentation"
      aria-hidden="true"
      {...rest}
      class={props.unstyled ? props.class : cn("ui-breadcrumb__separator", props.class)}
    >
      {props.children ?? (
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
        >
          <path d="M9 18l6-6-6-6" />
        </svg>
      )}
    </li>
  );
}

export function BreadcrumbEllipsis(props: SpanProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "children");
  return (
    <span
      role="presentation"
      aria-hidden="true"
      {...rest}
      class={props.unstyled ? props.class : cn("ui-breadcrumb__ellipsis", props.class)}
    >
      {props.children ?? "…"}
    </span>
  );
}
