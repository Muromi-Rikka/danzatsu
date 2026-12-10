"use client";

import type { ComponentProps } from "react";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/table/table.css";

type TablePartProps<Tag extends keyof React.JSX.IntrinsicElements> = Omit<
  ComponentProps<Tag>,
  "className"
> & {
  unstyled?: boolean;
  className?: string;
};

export interface TableProps extends Omit<ComponentProps<"table">, "className"> {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped table: a scroll container around a plain table.
 */
export function Table({ unstyled = false, className, ...props }: TableProps) {
  return (
    <div className={unstyled ? undefined : "ui-table__container"}>
      <table {...props} className={unstyled ? className : cn("ui-table", className)} />
    </div>
  );
}

export function TableHeader({ unstyled = false, className, ...props }: TablePartProps<"thead">) {
  return <thead {...props} className={unstyled ? className : cn("ui-table__header", className)} />;
}

export function TableBody({ unstyled = false, className, ...props }: TablePartProps<"tbody">) {
  return <tbody {...props} className={unstyled ? className : cn("ui-table__body", className)} />;
}

export function TableFooter({ unstyled = false, className, ...props }: TablePartProps<"tfoot">) {
  return <tfoot {...props} className={unstyled ? className : cn("ui-table__footer", className)} />;
}

export function TableRow({ unstyled = false, className, ...props }: TablePartProps<"tr">) {
  return <tr {...props} className={unstyled ? className : cn("ui-table__row", className)} />;
}

export function TableHead({ unstyled = false, className, ...props }: TablePartProps<"th">) {
  return <th {...props} className={unstyled ? className : cn("ui-table__head", className)} />;
}

export function TableCell({ unstyled = false, className, ...props }: TablePartProps<"td">) {
  return <td {...props} className={unstyled ? className : cn("ui-table__cell", className)} />;
}

export function TableCaption({ unstyled = false, className, ...props }: TablePartProps<"caption">) {
  return (
    <caption {...props} className={unstyled ? className : cn("ui-table__caption", className)} />
  );
}
