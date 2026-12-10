import { ChangeDetectionStrategy, Component, computed, Directive, input } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { type CssStyle, cssText } from "../lib/css";
import "@danzatsu/agent-ui-core/css/table/table.css";

export interface TableProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

/**
 * shadcn-shaped table: a scroll container around a plain table. The table
 * parts are attribute directives on the real `thead`/`tbody`/`tr`/... elements:
 * a custom element between a table's rows breaks the collapsed borders Chrome
 * paints between them, so the markup is the same as React's.
 */
@Component({
  selector: "dz-table",
  styles: [":where(:host) { display: contents; }"],
  template: `
    <div [attr.class]="containerClass()">
      <table [attr.class]="rootClass()" [attr.style]="styleText()">
        <ng-content />
      </table>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Table {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-table", this.className()),
  );
  protected readonly containerClass = computed(() =>
    this.unstyled() ? "" : "ui-table__container",
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface TablePartProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Directive({
  selector: "thead[dz-table-header]",
  host: { "[attr.class]": "rootClass()", "[attr.style]": "styleText()" },
})
export class TableHeader {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-table__header", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Directive({
  selector: "tbody[dz-table-body]",
  host: { "[attr.class]": "rootClass()", "[attr.style]": "styleText()" },
})
export class TableBody {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-table__body", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Directive({
  selector: "tfoot[dz-table-footer]",
  host: { "[attr.class]": "rootClass()", "[attr.style]": "styleText()" },
})
export class TableFooter {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-table__footer", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Directive({
  selector: "th[dz-table-head]",
  host: { "[attr.class]": "rootClass()", "[attr.style]": "styleText()" },
})
export class TableHead {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-table__head", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Directive({
  selector: "td[dz-table-cell]",
  host: { "[attr.class]": "rootClass()", "[attr.style]": "styleText()" },
})
export class TableCell {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-table__cell", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Directive({
  selector: "caption[dz-table-caption]",
  host: { "[attr.class]": "rootClass()", "[attr.style]": "styleText()" },
})
export class TableCaption {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-table__caption", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

@Directive({
  selector: "tr[dz-table-row]",
  host: {
    "[attr.class]": "rootClass()",
    "[attr.style]": "styleText()",
    "[attr.data-state]": "dataState() ?? null",
  },
})
export class TableRow {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  readonly dataState = input<string>(undefined, { alias: "data-state" });
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-table__row", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}
