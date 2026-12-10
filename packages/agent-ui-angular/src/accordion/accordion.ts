import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
} from "@angular/core";
import {
  Accordion as UiAccordion,
  AccordionHeader as UiAccordionHeader,
  AccordionItem as UiAccordionItem,
  AccordionPanel as UiAccordionPanel,
  AccordionTrigger as UiAccordionTrigger,
  type AccordionItemOpenChange,
} from "@ui-sdk/angular/accordion";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/accordion/accordion.css";

export type AccordionType = "single" | "multiple";

let nextId = 0;

export interface AccordionProps {
  type?: AccordionType;
  multiple?: boolean;
  value?: readonly string[];
  defaultValue?: readonly string[];
  collapsible?: boolean;
  disabled?: boolean;
  keepMounted?: boolean;
  hiddenUntilFound?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-accordion",
  hostDirectives: [
    {
      directive: UiAccordion,
      inputs: [
        "value",
        "defaultValue",
        "collapsible",
        "disabled",
        "multiple",
        "keepMounted",
        "hiddenUntilFound",
      ],
      outputs: ["valueChange: onValueChange", "beforeValueChange: onBeforeValueChange"],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `<div [attr.class]="rootClass()"><ng-content /></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Accordion {
  private readonly ui = inject(UiAccordion);
  private readonly id = `dz-accordion-${nextId++}`;

  readonly type = input<AccordionType>();
  readonly multiple = input<boolean>();
  readonly value = input<readonly string[]>();
  readonly defaultValue = input<readonly string[]>();
  readonly collapsible = input<boolean>();
  readonly disabled = input<boolean>();
  readonly keepMounted = input<boolean>();
  readonly hiddenUntilFound = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  readonly onValueChange = output<readonly string[]>();
  readonly onBeforeValueChange = output<unknown>();

  protected readonly isMultiple = computed(() =>
    this.type() === undefined ? this.multiple() : this.type() === "multiple",
  );
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-accordion", this.className()),
  );

  constructor() {
    effect(() => {
      const multiple = this.isMultiple();
      untracked(() => {
        if (multiple !== undefined) this.ui.handle.instance?.setOptions({ id: this.id, multiple });
      });
    });
  }
}

export interface AccordionItemProps {
  value?: string;
  disabled?: boolean;
  /** Runs before the item opens or closes; `change.cancel()` stops it. */
  onOpenChange?: (change: AccordionItemOpenChange) => void;
  /** Runs once the item's panel has finished opening or closing. */
  onOpenChangeComplete?: (open: boolean) => void;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-accordion-item",
  hostDirectives: [
    {
      directive: UiAccordionItem,
      inputs: ["value", "disabled"],
      outputs: ["beforeOpenChange: onOpenChange", "openChangeComplete: onOpenChangeComplete"],
    },
  ],
  host: { "[class]": "rootClass()" },
  styles: [":where(:host) { display: block; }"],
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccordionItem {
  readonly value = input<string>();
  readonly disabled = input(false);
  readonly onOpenChange = output<AccordionItemOpenChange>();
  readonly onOpenChangeComplete = output<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-accordion__item", this.className()),
  );
}

export interface AccordionTriggerProps {
  disabled?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-accordion-trigger",
  imports: [UiAccordionHeader, UiAccordionTrigger],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <h3 uiAccordionHeader [attr.class]="headerClass()">
      <button uiAccordionTrigger [attr.class]="triggerClass()" [disabled]="disabled()">
        <ng-content />
      </button>
    </h3>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccordionTrigger {
  readonly disabled = input(false);
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly headerClass = computed(() => (this.unstyled() ? "" : "ui-accordion__header"));
  protected readonly triggerClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-accordion__trigger", this.className()),
  );
}

export interface AccordionContentProps {
  keepMounted?: boolean;
  hiddenUntilFound?: boolean;
  className?: string;
  unstyled?: boolean;
}

@Component({
  selector: "dz-accordion-content",
  imports: [UiAccordionPanel],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div
      uiAccordionPanel
      [attr.class]="rootClass()"
      [keepMounted]="keepMounted()"
      [hiddenUntilFound]="hiddenUntilFound()"
    >
      <ng-content />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccordionContent {
  readonly keepMounted = input<boolean>();
  readonly hiddenUntilFound = input<boolean>();
  readonly className = input("");
  readonly unstyled = input(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-accordion__content", this.className()),
  );
}
