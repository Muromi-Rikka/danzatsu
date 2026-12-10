import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Command as UiCommand,
  CommandEmpty as UiCommandEmpty,
  CommandGroup as UiCommandGroup,
  CommandInput as UiCommandInput,
  CommandItem as UiCommandItem,
  CommandList as UiCommandList,
  CommandSeparator as UiCommandSeparator,
  CommandShortcut as UiCommandShortcut,
} from "@ui-sdk/angular/command";
import {
  Dialog as UiDialog,
  DialogClose as UiDialogClose,
  DialogContent as UiDialogContent,
  DialogDescription as UiDialogDescription,
  DialogTitle as UiDialogTitle,
} from "@ui-sdk/angular/dialog";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/command/command.css";

const HOST = ":where(:host) { display: contents; }";

export interface CommandProps {
  value?: string | null;
  defaultValue?: string | null;
  query?: string;
  defaultQuery?: string;
  pages?: readonly string[];
  defaultPages?: readonly string[];
  pendingAnnouncement?: string;
  items?: unknown;
  emptyItems?: unknown;
  filter?: unknown;
  autoHighlight?: boolean;
  loop?: boolean;
  status?: unknown;
  announcement?: string;
  controller?: unknown;
  debug?: boolean;
}

@Component({
  selector: "dz-command",
  hostDirectives: [
    {
      directive: UiCommand,
      inputs: [
        "debug",
        "value",
        "defaultValue",
        "query",
        "defaultQuery",
        "pages",
        "defaultPages",
        "pendingAnnouncement",
        "items",
        "emptyItems",
        "filter",
        "autoHighlight",
        "loop",
        "status",
        "announcement",
        "controller",
      ],
      outputs: [
        "valueChange: onValueChange",
        "beforeValueChange: onBeforeValueChange",
        "queryChange: onQueryChange",
        "beforeQueryChange: onBeforeQueryChange",
        "pagesChange: onPagesChange",
        "beforePagesChange: onBeforePagesChange",
        "action: onAction",
        "loadMore: onLoadMore",
      ],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Command {
  readonly value = input<string | null>();
  readonly defaultValue = input<string | null>();
  readonly query = input<string>();
  readonly defaultQuery = input<string>();
  readonly pages = input<readonly string[]>();
  readonly defaultPages = input<readonly string[]>();
  readonly pendingAnnouncement = input<string>();
  readonly items = input<any>();
  readonly emptyItems = input<any>();
  readonly filter = input<any>();
  readonly autoHighlight = input<boolean>();
  readonly loop = input<boolean>();
  readonly status = input<any>();
  readonly announcement = input<string>();
  readonly controller = input<any>();
  readonly debug = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onValueChange = output<unknown>();
  readonly onBeforeValueChange = output<unknown>();
  readonly onQueryChange = output<unknown>();
  readonly onBeforeQueryChange = output<unknown>();
  readonly onPagesChange = output<unknown>();
  readonly onBeforePagesChange = output<unknown>();
  readonly onAction = output<{ value: string }>();
  readonly onLoadMore = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-command", this.className()),
  );
}

export interface CommandInputProps {
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-command-input",
  imports: [UiCommandInput],
  styles: [HOST],
  template: `
    <input
      uiCommandInput
      [attr.class]="rootClass()"
      [attr.aria-label]="ariaLabel() ?? null"
      [attr.placeholder]="placeholder() ?? null"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandInput {
  readonly ariaLabel = input<string>();
  readonly placeholder = input<string>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-command__input", this.className()),
  );
}

export interface CommandListProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-command-list",
  imports: [UiCommandList],
  styles: [HOST],
  template: `<div uiCommandList [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandList {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-command__list", this.className()),
  );
}

export interface CommandGroupProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-command-group",
  imports: [UiCommandGroup],
  styles: [HOST],
  template: `<div uiCommandGroup [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandGroup {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-command__group", this.className()),
  );
}

export interface CommandItemProps {
  value?: string;
  label?: string;
  keywords?: string;
  disabled?: boolean;
  shortcut?: string;
  page?: string;
  index?: number;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-command-item",
  hostDirectives: [
    {
      directive: UiCommandItem,
      inputs: ["value", "label", "keywords", "disabled", "shortcut", "page", "index"],
      outputs: ["select: onSelect"],
    },
  ],
  host: { "[class]": "rootClass()" },
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandItem {
  readonly value = input<string>();
  readonly label = input<string>();
  readonly keywords = input<string>();
  readonly disabled = input(false);
  readonly shortcut = input<string>();
  readonly page = input<string>();
  readonly index = input<number>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onSelect = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-command__item", this.className()),
  );
}

export interface CommandEmptyProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-command-empty",
  imports: [UiCommandEmpty],
  styles: [HOST],
  template: `<div uiCommandEmpty [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandEmpty {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-command__empty", this.className()),
  );
}

export interface CommandSeparatorProps {
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-command-separator",
  imports: [UiCommandSeparator],
  styles: [HOST],
  template: `<div uiCommandSeparator [attr.class]="rootClass()"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandSeparator {
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-command__separator", this.className()),
  );
}

export interface CommandShortcutProps {
  shortcut?: string;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-command-shortcut",
  imports: [UiCommandShortcut],
  styles: [HOST],
  template: `<span uiCommandShortcut [shortcut]="shortcut()" [attr.class]="rootClass()"
    ><ng-content
  /></span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandShortcut {
  readonly shortcut = input<string>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-command__shortcut", this.className()),
  );
}

export interface CommandDialogProps {
  open?: boolean;
  defaultOpen?: boolean;
  title?: string;
  description?: string;
  showCloseButton?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-command-dialog",
  hostDirectives: [{ directive: UiCommand }],
  imports: [UiDialog, UiDialogContent, UiDialogTitle, UiDialogDescription, UiDialogClose],
  styles: [HOST],
  template: `
    <ng-container
      uiDialog
      [open]="open()"
      [defaultOpen]="defaultOpen()"
      (openChange)="onOpenChange.emit($event)"
    >
      <div *uiDialogContent="let dialog" [attr.class]="dialogClass()">
        <div [attr.class]="headerClass()">
          <h2 uiDialogTitle [attr.class]="titleClass()">{{ title() }}</h2>
          <p uiDialogDescription [attr.class]="descriptionClass()">{{ description() }}</p>
        </div>
        <div [attr.class]="commandClass()"><ng-content /></div>
        @if (showCloseButton()) {
          <button uiDialogClose type="button" [attr.class]="closeClass()" aria-label="Close">
            <span aria-hidden="true">×</span>
          </button>
        }
      </div>
    </ng-container>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CommandDialog {
  readonly open = input<boolean>();
  readonly defaultOpen = input<boolean>();
  readonly title = input("Command Palette");
  readonly description = input("Search for a command to run...");
  readonly showCloseButton = input(true);
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onOpenChange = output<boolean>();

  protected readonly dialogClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-command__dialog", this.className()),
  );
  protected readonly headerClass = computed(() =>
    this.unstyled() ? "" : "ui-command__dialog-header",
  );
  protected readonly titleClass = computed(() =>
    this.unstyled() ? "" : "ui-command__dialog-title",
  );
  protected readonly descriptionClass = computed(() =>
    this.unstyled() ? "" : "ui-command__dialog-description",
  );
  protected readonly commandClass = computed(() =>
    this.unstyled() ? "ui-command__dialog-command" : cn("ui-command", "ui-command__dialog-command"),
  );
  protected readonly closeClass = computed(() =>
    this.unstyled() ? "" : "ui-command__dialog-close",
  );
}
