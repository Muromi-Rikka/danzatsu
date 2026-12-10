"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Pagination as UIPagination,
  PaginationEllipsis as UIPaginationEllipsis,
  PaginationItem as UIPaginationItem,
  PaginationLink as UIPaginationLink,
  PaginationList as UIPaginationList,
  PaginationNext as UIPaginationNext,
  PaginationPrevious as UIPaginationPrevious,
} from "@ui-sdk/react/pagination";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/pagination/pagination.css";

export interface PaginationProps extends Omit<
  ComponentProps<typeof UIPagination>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/** shadcn-shaped pagination on the ui-sdk pagination behavior. */
export function Pagination({ unstyled = false, className, ...props }: PaginationProps) {
  return (
    <UIPagination {...props} className={unstyled ? className : cn("ui-pagination", className)} />
  );
}

export interface PaginationContentProps extends Omit<
  ComponentProps<typeof UIPaginationList>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function PaginationContent({
  unstyled = false,
  className,
  ...props
}: PaginationContentProps) {
  return (
    <UIPaginationList
      {...props}
      className={unstyled ? className : cn("ui-pagination__content", className)}
    />
  );
}

export interface PaginationItemProps extends Omit<
  ComponentProps<typeof UIPaginationItem>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function PaginationItem({ unstyled = false, className, ...props }: PaginationItemProps) {
  return (
    <UIPaginationItem
      {...props}
      className={unstyled ? className : cn("ui-pagination__item", className)}
    />
  );
}

export interface PaginationLinkProps extends Omit<
  ComponentProps<typeof UIPaginationLink>,
  "className" | "children"
> {
  /** Marks the current page and points `aria-current` at it. */
  isActive?: boolean;
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function PaginationLink({
  isActive = false,
  unstyled = false,
  className,
  render,
  ...props
}: PaginationLinkProps) {
  const active = isActive ? { "data-active": "true", "aria-current": "page" as const } : {};
  return (
    <UIPaginationLink
      {...props}
      {...active}
      render={
        render ?? ((partProps: Record<string, any>) => <a {...partProps}>{partProps.children}</a>)
      }
      className={unstyled ? className : cn("ui-pagination__link", className)}
    />
  );
}

export interface PaginationPreviousProps extends Omit<
  ComponentProps<typeof UIPaginationPrevious>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function PaginationPrevious({
  unstyled = false,
  className,
  ...props
}: PaginationPreviousProps) {
  return (
    <UIPaginationPrevious
      {...props}
      aria-label={props["aria-label"] ?? "Previous page"}
      className={unstyled ? className : cn("ui-pagination__previous", className)}
    />
  );
}

export interface PaginationNextProps extends Omit<
  ComponentProps<typeof UIPaginationNext>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function PaginationNext({ unstyled = false, className, ...props }: PaginationNextProps) {
  return (
    <UIPaginationNext
      {...props}
      aria-label={props["aria-label"] ?? "Next page"}
      className={unstyled ? className : cn("ui-pagination__next", className)}
    />
  );
}

export interface PaginationEllipsisProps extends Omit<
  ComponentProps<typeof UIPaginationEllipsis>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function PaginationEllipsis({
  unstyled = false,
  className,
  ...props
}: PaginationEllipsisProps) {
  return (
    <UIPaginationEllipsis
      {...props}
      className={unstyled ? className : cn("ui-pagination__ellipsis", className)}
    />
  );
}
