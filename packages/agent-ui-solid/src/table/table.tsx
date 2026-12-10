"use client";

import { omit } from "solid-js";
import type { JSX } from "@solidjs/web";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/table/table.css";

type TablePartProps<T> = Omit<JSX.HTMLAttributes<T>, "class"> & {
  unstyled?: boolean;
  class?: string;
};

export interface TableProps extends Omit<JSX.HTMLAttributes<HTMLTableElement>, "class"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
}

/**
 * shadcn-shaped table: a scroll container around a plain table.
 */
export function Table(props: TableProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <div class={props.unstyled ? undefined : "ui-table__container"}>
      <table {...rest} class={props.unstyled ? props.class : cn("ui-table", props.class)} />
    </div>
  );
}

export function TableHeader(props: TablePartProps<HTMLTableSectionElement>): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <thead {...rest} class={props.unstyled ? props.class : cn("ui-table__header", props.class)} />
  );
}

export function TableBody(props: TablePartProps<HTMLTableSectionElement>): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <tbody {...rest} class={props.unstyled ? props.class : cn("ui-table__body", props.class)} />
  );
}

export function TableFooter(props: TablePartProps<HTMLTableSectionElement>): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <tfoot {...rest} class={props.unstyled ? props.class : cn("ui-table__footer", props.class)} />
  );
}

export function TableRow(props: TablePartProps<HTMLTableRowElement>): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return <tr {...rest} class={props.unstyled ? props.class : cn("ui-table__row", props.class)} />;
}

export function TableHead(props: TablePartProps<HTMLTableCellElement>): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return <th {...rest} class={props.unstyled ? props.class : cn("ui-table__head", props.class)} />;
}

export function TableCell(props: TablePartProps<HTMLTableCellElement>): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return <td {...rest} class={props.unstyled ? props.class : cn("ui-table__cell", props.class)} />;
}

export function TableCaption(props: TablePartProps<HTMLTableCaptionElement>): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <caption
      {...rest}
      class={props.unstyled ? props.class : cn("ui-table__caption", props.class)}
    />
  );
}
