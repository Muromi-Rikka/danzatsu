"use client";

import type { ComponentProps, ReactNode } from "react";
import {
  Command as UICommand,
  CommandEmpty as UICommandEmpty,
  CommandGroup as UICommandGroup,
  CommandInput as UICommandInput,
  CommandItem as UICommandItem,
  CommandList as UICommandList,
  CommandSeparator as UICommandSeparator,
  CommandShortcut as UICommandShortcut,
} from "@ui-sdk/react/command";
import {
  Dialog as UIDialog,
  DialogClose as UIDialogClose,
  DialogContent as UIDialogContent,
  DialogDescription as UIDialogDescription,
  DialogTitle as UIDialogTitle,
} from "@ui-sdk/react/dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/command/command.css";

export interface CommandProps extends Omit<
  ComponentProps<typeof UICommand>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

/** A search field over an always-open list of commands, from ui-sdk command. */
export function Command({ unstyled = false, className, ...props }: CommandProps) {
  return <UICommand {...props} className={unstyled ? className : cn("ui-command", className)} />;
}

export interface CommandInputProps extends Omit<
  ComponentProps<typeof UICommandInput>,
  "className"
> {
  unstyled?: boolean;
  className?: string;
}

export function CommandInput({ unstyled = false, className, ...props }: CommandInputProps) {
  return (
    <UICommandInput
      {...props}
      className={unstyled ? className : cn("ui-command__input", className)}
    />
  );
}

export interface CommandListProps extends Omit<
  ComponentProps<typeof UICommandList>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CommandList({ unstyled = false, className, children, ...props }: CommandListProps) {
  return (
    <UICommandList {...props} className={unstyled ? className : cn("ui-command__list", className)}>
      {children}
    </UICommandList>
  );
}

export interface CommandEmptyProps extends Omit<
  ComponentProps<typeof UICommandEmpty>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CommandEmpty({
  unstyled = false,
  className,
  children,
  ...props
}: CommandEmptyProps) {
  return (
    <UICommandEmpty
      {...props}
      className={unstyled ? className : cn("ui-command__empty", className)}
    >
      {children}
    </UICommandEmpty>
  );
}

export interface CommandGroupProps extends Omit<
  ComponentProps<typeof UICommandGroup>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CommandGroup({ unstyled = false, className, ...props }: CommandGroupProps) {
  return (
    <UICommandGroup
      {...props}
      className={unstyled ? className : cn("ui-command__group", className)}
    />
  );
}

export interface CommandItemProps extends Omit<
  ComponentProps<typeof UICommandItem>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CommandItem({ unstyled = false, className, ...props }: CommandItemProps) {
  return (
    <UICommandItem
      {...props}
      className={unstyled ? className : cn("ui-command__item", className)}
    />
  );
}

export interface CommandShortcutProps extends Omit<
  ComponentProps<typeof UICommandShortcut>,
  "className" | "children"
> {
  unstyled?: boolean;
  className?: string;
  children?: ReactNode;
}

export function CommandShortcut({ unstyled = false, className, ...props }: CommandShortcutProps) {
  return (
    <UICommandShortcut
      {...props}
      className={unstyled ? className : cn("ui-command__shortcut", className)}
    />
  );
}

export interface CommandSeparatorProps extends Omit<
  ComponentProps<typeof UICommandSeparator>,
  "className"
> {
  unstyled?: boolean;
  className?: string;
}

export function CommandSeparator({ unstyled = false, className, ...props }: CommandSeparatorProps) {
  return (
    <UICommandSeparator
      {...props}
      className={unstyled ? className : cn("ui-command__separator", className)}
    />
  );
}

export interface CommandDialogProps extends Omit<ComponentProps<typeof UIDialog>, "children"> {
  /** Names the dialog for screen readers. */
  title?: string;
  /** Describes the dialog for screen readers. */
  description?: string;
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
  /** Shows the close button in the dialog's corner. */
  showCloseButton?: boolean;
  children?: ReactNode;
}

/** A command palette: the ui-sdk dialog around a ui-sdk command list. */
export function CommandDialog({
  title = "Command Palette",
  description = "Search for a command to run...",
  unstyled = false,
  className,
  showCloseButton = true,
  children,
  ...props
}: CommandDialogProps) {
  return (
    <UIDialog {...props}>
      <UIDialogContent className={unstyled ? className : cn("ui-command__dialog", className)}>
        <div className={unstyled ? undefined : "ui-command__dialog-header"}>
          <UIDialogTitle className={unstyled ? undefined : "ui-command__dialog-title"}>
            {title}
          </UIDialogTitle>
          <UIDialogDescription className={unstyled ? undefined : "ui-command__dialog-description"}>
            {description}
          </UIDialogDescription>
        </div>
        <Command unstyled={unstyled} className="ui-command__dialog-command">
          {children}
        </Command>
        {showCloseButton && (
          <UIDialogClose
            className={unstyled ? undefined : "ui-command__dialog-close"}
            aria-label="Close"
          >
            <span aria-hidden="true">×</span>
          </UIDialogClose>
        )}
      </UIDialogContent>
    </UIDialog>
  );
}
