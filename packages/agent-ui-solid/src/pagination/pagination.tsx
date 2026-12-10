"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Pagination as UIPagination,
  PaginationEllipsis as UIPaginationEllipsis,
  PaginationItem as UIPaginationItem,
  PaginationLink as UIPaginationLink,
  PaginationList as UIPaginationList,
  PaginationNext as UIPaginationNext,
  PaginationPrevious as UIPaginationPrevious,
} from "@ui-sdk/solid/pagination";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/pagination/pagination.css";

type UIRootProps = Parameters<typeof UIPagination>[0];

export interface PaginationProps extends Omit<UIRootProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

/** shadcn-shaped pagination on the ui-sdk solid pagination behavior. */
export function Pagination(props: PaginationProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIPagination
      {...rest}
      class={props.unstyled ? props.class : cn("ui-pagination", props.class)}
    />
  );
}

type UIListProps = Parameters<typeof UIPaginationList>[0];

export interface PaginationContentProps extends Omit<UIListProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function PaginationContent(props: PaginationContentProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIPaginationList
      {...rest}
      class={props.unstyled ? props.class : cn("ui-pagination__content", props.class)}
    />
  );
}

type UIItemProps = Parameters<typeof UIPaginationItem>[0];

export interface PaginationItemProps extends Omit<UIItemProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function PaginationItem(props: PaginationItemProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIPaginationItem
      {...rest}
      class={props.unstyled ? props.class : cn("ui-pagination__item", props.class)}
    />
  );
}

type UILinkProps = Parameters<typeof UIPaginationLink>[0];

export interface PaginationLinkProps extends Omit<UILinkProps, "class"> {
  /** Marks the current page and points `aria-current` at it. */
  isActive?: boolean;
  unstyled?: boolean;
  class?: string;
}

export function PaginationLink(props: PaginationLinkProps): JSX.Element {
  const rest = omit(props, "isActive", "unstyled", "class", "render");
  return (
    <UIPaginationLink
      {...rest}
      render={
        props.render ??
        ((partProps: Record<string, any>) => (
          <a
            {...partProps}
            data-active={props.isActive ? "true" : undefined}
            aria-current={props.isActive ? "page" : partProps["aria-current"]}
          >
            {partProps.children}
          </a>
        ))
      }
      class={props.unstyled ? props.class : cn("ui-pagination__link", props.class)}
    />
  );
}

type UIPreviousProps = Parameters<typeof UIPaginationPrevious>[0];

export interface PaginationPreviousProps extends Omit<UIPreviousProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function PaginationPrevious(props: PaginationPreviousProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "aria-label");
  return (
    <UIPaginationPrevious
      {...rest}
      aria-label={props["aria-label"] ?? "Previous page"}
      class={props.unstyled ? props.class : cn("ui-pagination__previous", props.class)}
    />
  );
}

type UINextProps = Parameters<typeof UIPaginationNext>[0];

export interface PaginationNextProps extends Omit<UINextProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function PaginationNext(props: PaginationNextProps): JSX.Element {
  const rest = omit(props, "unstyled", "class", "aria-label");
  return (
    <UIPaginationNext
      {...rest}
      aria-label={props["aria-label"] ?? "Next page"}
      class={props.unstyled ? props.class : cn("ui-pagination__next", props.class)}
    />
  );
}

type UIEllipsisProps = Parameters<typeof UIPaginationEllipsis>[0];

export interface PaginationEllipsisProps extends Omit<UIEllipsisProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function PaginationEllipsis(props: PaginationEllipsisProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UIPaginationEllipsis
      {...rest}
      class={props.unstyled ? props.class : cn("ui-pagination__ellipsis", props.class)}
    />
  );
}
