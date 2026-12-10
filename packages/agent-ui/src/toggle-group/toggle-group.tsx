"use client";

import type { ComponentProps, ReactNode } from "react";
import { Toggle as UIToggle, ToggleGroup as UIToggleGroup } from "@ui-sdk/react/toggle";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toggle-group/toggle-group.css";

type UIToggleGroupProps = ComponentProps<typeof UIToggleGroup>;
type UIToggleProps = ComponentProps<typeof UIToggle>;

export type ToggleGroupType = "single" | "multiple";
export type ToggleGroupVariant = "default" | "outline";
export type ToggleGroupSize = "default" | "sm" | "lg";

export interface ToggleGroupProps extends Omit<
  UIToggleGroupProps,
  "className" | "children" | "value" | "defaultValue" | "onValueChange" | "multiple"
> {
  /** One pressed item, or several. */
  type?: ToggleGroupType;
  /** The pressed value(s); a string for `single`, an array for `multiple`. */
  value?: string | string[];
  defaultValue?: string | string[];
  onValueChange?: (value: string | string[]) => void;
  /** Visual treatment applied to every item through the group attribute. */
  variant?: ToggleGroupVariant;
  /** Control height applied to every item through the group attribute. */
  size?: ToggleGroupSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

export interface ToggleGroupItemProps extends Omit<UIToggleProps, "className" | "children"> {
  /** Overrides the group's visual treatment for this item. */
  variant?: ToggleGroupVariant;
  /** Overrides the group's control height for this item. */
  size?: ToggleGroupSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  className?: string;
  children?: ReactNode;
}

function toArray(value: string | string[] | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value : [value];
}

/**
 * shadcn-shaped toggle group: the ui-sdk group owns the single tab stop and
 * the arrow keys; `type` maps to its `multiple` option.
 */
export function ToggleGroup({
  type = "single",
  value,
  defaultValue,
  onValueChange,
  variant = "default",
  size = "default",
  unstyled = false,
  className,
  children,
  ...props
}: ToggleGroupProps) {
  const styled = !unstyled;
  return (
    <UIToggleGroup
      {...props}
      multiple={type === "multiple"}
      value={toArray(value)}
      defaultValue={toArray(defaultValue)}
      onValueChange={(next, _details) => {
        onValueChange?.(type === "multiple" ? next : (next[0] ?? ""));
      }}
      data-variant={styled ? variant : undefined}
      data-size={styled ? size : undefined}
      className={styled ? cn("ui-toggle-group", className) : className}
    >
      {children}
    </UIToggleGroup>
  );
}

export function ToggleGroupItem({
  variant,
  size,
  unstyled = false,
  className,
  ...props
}: ToggleGroupItemProps) {
  const styled = !unstyled;
  return (
    <UIToggle
      {...props}
      data-variant={styled ? variant : undefined}
      data-size={styled ? size : undefined}
      className={styled ? cn("ui-toggle-group__item", className) : className}
    />
  );
}
