import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import {
  Tabs as UiTabs,
  TabsList as UiTabsList,
  TabsPanel as UiTabsPanel,
  TabsTab as UiTabsTab,
} from "@ui-sdk/angular/tabs";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/tabs/tabs.css";

export type TabsListVariant = "default" | "line";

export interface TabsProps {
  value?: string | null;
  defaultValue?: string | null;
  orientation?: "horizontal" | "vertical";
  activation?: "manual" | "automatic";
  loop?: boolean;
  hiddenUntilFound?: boolean;
  className?: string;
  unstyled?: boolean;
  onValueChange?: (value: string | null) => void;
}

@Component({
  selector: "dz-tabs",
  hostDirectives: [
    {
      directive: UiTabs,
      inputs: ["value", "defaultValue", "orientation", "activation", "loop", "hiddenUntilFound"],
      outputs: ["valueChange: onValueChange", "beforeValueChange: onBeforeValueChange"],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Tabs {
  readonly value = input<string | null>();
  readonly defaultValue = input<string | null>();
  readonly orientation = input<"horizontal" | "vertical">();
  readonly activation = input<"manual" | "automatic">();
  readonly loop = input<boolean>();
  readonly hiddenUntilFound = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onValueChange = output<string | null>();
  readonly onBeforeValueChange = output<unknown>();
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-tabs", this.className()),
  );
}

export interface TabsListProps {
  variant?: TabsListVariant;
  ariaLabel?: string;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-tabs-list",
  imports: [UiTabsList],
  styles: [":where(:host) { display: contents; }"],
  template: `<div
    uiTabsList
    [attr.class]="rootClass()"
    [attr.data-variant]="variantAttr()"
    [attr.aria-label]="ariaLabel() ?? null"
  >
    <ng-content />
  </div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsList {
  readonly variant = input<TabsListVariant>("default");
  readonly ariaLabel = input<string>(undefined, { alias: "aria-label" });
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly variantAttr = computed(() => (this.unstyled() ? null : this.variant()));
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-tabs__list", this.className()),
  );
}

export interface TabsTriggerProps {
  value: string;
  disabled?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-tabs-trigger",
  imports: [UiTabsTab],
  styles: [":where(:host) { display: contents; }"],
  template: `<button uiTabsTab [attr.class]="rootClass()" [value]="value()" [disabled]="disabled()">
    <ng-content />
  </button>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsTrigger {
  readonly value = input.required<string>();
  readonly disabled = input(false);
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-tabs__trigger", this.className()),
  );
}

export interface TabsContentProps {
  value: string;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-tabs-content",
  imports: [UiTabsPanel],
  styles: [":where(:host) { display: contents; }"],
  template: `<div *uiTabsPanel="value()" [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TabsContent {
  readonly value = input.required<string>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-tabs__content", this.className()),
  );
}
