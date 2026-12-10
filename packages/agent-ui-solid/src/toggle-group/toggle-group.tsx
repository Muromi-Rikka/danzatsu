"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import { Toggle as UIToggle, ToggleGroup as UIToggleGroup } from "@ui-sdk/solid/toggle";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/toggle-group/toggle-group.css";

type UIToggleGroupProps = Parameters<typeof UIToggleGroup>[0];
type UIToggleProps = Parameters<typeof UIToggle>[0];

export type ToggleGroupType = "single" | "multiple";
export type ToggleGroupVariant = "default" | "outline";
export type ToggleGroupSize = "default" | "sm" | "lg";

export interface ToggleGroupProps extends Omit<
  UIToggleGroupProps,
  "class" | "children" | "value" | "defaultValue" | "onValueChange" | "multiple"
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
  class?: string;
  children?: JSX.Element;
}

export interface ToggleGroupItemProps extends Omit<UIToggleProps, "class" | "children"> {
  /** Overrides the group's visual treatment for this item. */
  variant?: ToggleGroupVariant;
  /** Overrides the group's control height for this item. */
  size?: ToggleGroupSize;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  /** Merged with the base class, never replaced. */
  class?: string;
  children?: JSX.Element;
}

function toArray(value: string | string[] | undefined): string[] | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value : [value];
}

/**
 * shadcn-shaped toggle group: the ui-sdk group owns the single tab stop and
 * the arrow keys; `type` maps to its `multiple` option.
 */
export function ToggleGroup(props: ToggleGroupProps): JSX.Element {
  const rest = omit(
    props,
    "type",
    "value",
    "defaultValue",
    "onValueChange",
    "variant",
    "size",
    "unstyled",
    "class",
  );
  const styled = () => !props.unstyled;
  const type = () => props.type ?? "single";
  return (
    <UIToggleGroup
      {...rest}
      multiple={type() === "multiple"}
      value={toArray(props.value)}
      defaultValue={toArray(props.defaultValue)}
      onValueChange={(next) =>
        props.onValueChange?.(type() === "multiple" ? next : (next[0] ?? ""))
      }
      data-variant={styled() ? (props.variant ?? "default") : undefined}
      data-size={styled() ? (props.size ?? "default") : undefined}
      class={styled() ? cn("ui-toggle-group", props.class) : props.class}
    />
  );
}

export function ToggleGroupItem(props: ToggleGroupItemProps): JSX.Element {
  const rest = omit(props, "variant", "size", "unstyled", "class");
  const styled = () => !props.unstyled;
  return (
    <UIToggle
      {...rest}
      data-variant={styled() ? props.variant : undefined}
      data-size={styled() ? props.size : undefined}
      class={styled() ? cn("ui-toggle-group__item", props.class) : props.class}
    />
  );
}
