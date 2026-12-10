"use client";

import type { JSX } from "@solidjs/web";
import { omit } from "solid-js";
import {
  Command as UICommand,
  CommandEmpty as UICommandEmpty,
  CommandGroup as UICommandGroup,
  CommandInput as UICommandInput,
  CommandItem as UICommandItem,
  CommandList as UICommandList,
  CommandSeparator as UICommandSeparator,
  CommandShortcut as UICommandShortcut,
} from "@ui-sdk/solid/command";
import {
  Dialog as UIDialog,
  DialogClose as UIDialogClose,
  DialogContent as UIDialogContent,
  DialogDescription as UIDialogDescription,
  DialogTitle as UIDialogTitle,
} from "@ui-sdk/solid/dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/command/command.css";

type UICommandRootProps = Parameters<typeof UICommand>[0];

export interface CommandProps extends Omit<UICommandRootProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

/** A search field over an always-open list of commands, from ui-sdk command. */
export function Command(props: CommandProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICommand {...rest} class={props.unstyled ? props.class : cn("ui-command", props.class)} />
  );
}

type UIInputProps = Parameters<typeof UICommandInput>[0];

export interface CommandInputProps extends Omit<UIInputProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CommandInput(props: CommandInputProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICommandInput
      {...rest}
      class={props.unstyled ? props.class : cn("ui-command__input", props.class)}
    />
  );
}

type UIListProps = Parameters<typeof UICommandList>[0];

export interface CommandListProps extends Omit<UIListProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CommandList(props: CommandListProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICommandList
      {...rest}
      class={props.unstyled ? props.class : cn("ui-command__list", props.class)}
    />
  );
}

type UIEmptyProps = Parameters<typeof UICommandEmpty>[0];

export interface CommandEmptyProps extends Omit<UIEmptyProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CommandEmpty(props: CommandEmptyProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICommandEmpty
      {...rest}
      class={props.unstyled ? props.class : cn("ui-command__empty", props.class)}
    />
  );
}

type UIGroupProps = Parameters<typeof UICommandGroup>[0];

export interface CommandGroupProps extends Omit<UIGroupProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CommandGroup(props: CommandGroupProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICommandGroup
      {...rest}
      class={props.unstyled ? props.class : cn("ui-command__group", props.class)}
    />
  );
}

type UIItemProps = Parameters<typeof UICommandItem>[0];

export interface CommandItemProps extends Omit<UIItemProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CommandItem(props: CommandItemProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICommandItem
      {...rest}
      class={props.unstyled ? props.class : cn("ui-command__item", props.class)}
    />
  );
}

type UIShortcutProps = Parameters<typeof UICommandShortcut>[0];

export interface CommandShortcutProps extends Omit<UIShortcutProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CommandShortcut(props: CommandShortcutProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICommandShortcut
      {...rest}
      class={props.unstyled ? props.class : cn("ui-command__shortcut", props.class)}
    />
  );
}

type UISeparatorProps = Parameters<typeof UICommandSeparator>[0];

export interface CommandSeparatorProps extends Omit<UISeparatorProps, "class"> {
  unstyled?: boolean;
  class?: string;
}

export function CommandSeparator(props: CommandSeparatorProps): JSX.Element {
  const rest = omit(props, "unstyled", "class");
  return (
    <UICommandSeparator
      {...rest}
      class={props.unstyled ? props.class : cn("ui-command__separator", props.class)}
    />
  );
}

type UIDialogProps = Parameters<typeof UIDialog>[0];

export interface CommandDialogProps extends Omit<UIDialogProps, "children"> {
  /** Names the dialog for screen readers. */
  title?: string;
  /** Describes the dialog for screen readers. */
  description?: string;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  class?: string;
  /** Shows the close button in the dialog's corner. */
  showCloseButton?: boolean;
  children?: JSX.Element;
}

/** A command palette: the ui-sdk dialog around a ui-sdk command list. */
export function CommandDialog(props: CommandDialogProps): JSX.Element {
  const rest = omit(
    props,
    "title",
    "description",
    "unstyled",
    "class",
    "showCloseButton",
    "children",
  );
  return (
    <UIDialog {...rest}>
      <UIDialogContent class={props.unstyled ? props.class : cn("ui-command__dialog", props.class)}>
        <div class={props.unstyled ? undefined : "ui-command__dialog-header"}>
          <UIDialogTitle class={props.unstyled ? undefined : "ui-command__dialog-title"}>
            {props.title ?? "Command Palette"}
          </UIDialogTitle>
          <UIDialogDescription
            class={props.unstyled ? undefined : "ui-command__dialog-description"}
          >
            {props.description ?? "Search for a command to run..."}
          </UIDialogDescription>
        </div>
        <Command unstyled={props.unstyled} class="ui-command__dialog-command">
          {props.children}
        </Command>
        {(props.showCloseButton ?? true) ? (
          <UIDialogClose
            class={props.unstyled ? undefined : "ui-command__dialog-close"}
            aria-label="Close"
          >
            <span aria-hidden="true">×</span>
          </UIDialogClose>
        ) : null}
      </UIDialogContent>
    </UIDialog>
  );
}
