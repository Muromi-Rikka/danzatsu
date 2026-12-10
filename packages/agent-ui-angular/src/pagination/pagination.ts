import { ChangeDetectionStrategy, Component, computed, inject, input, output } from "@angular/core";
import {
  Pagination as UiPagination,
  PaginationEllipsis as UiPaginationEllipsis,
  PaginationItem as UiPaginationItem,
  PaginationLink as UiPaginationLink,
  PaginationList as UiPaginationList,
  PaginationNext as UiPaginationNext,
  PaginationPrevious as UiPaginationPrevious,
} from "@ui-sdk/angular/pagination";
import type { PaginationOptions } from "@ui-sdk/angular/pagination";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import { cssText } from "../lib/css";
import type { CssStyle } from "../lib/css";
import "@danzatsu/agent-ui-core/css/pagination/pagination.css";

export interface PaginationProps {
  debug?: boolean;
  /** The current page, from 1. */
  page?: number;
  defaultPage?: number;
  pageCount?: number;
  total?: number;
  pageSize?: number;
  siblings?: number;
  boundaries?: number;
  /** The URL of a page. With it, parts are links instead of buttons. */
  getHref?: PaginationOptions["getHref"];
  disabled?: boolean;
  controller?: PaginationOptions["controller"];
  ariaLabel?: string;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-pagination",
  hostDirectives: [
    {
      directive: UiPagination,
      inputs: [
        "debug",
        "page",
        "defaultPage",
        "pageCount",
        "total",
        "pageSize",
        "siblings",
        "boundaries",
        "getHref",
        "disabled",
        "controller",
      ],
      outputs: ["pageChange: onPageChange", "beforePageChange: onBeforePageChange"],
    },
  ],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <nav
      role="navigation"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
      [attr.aria-label]="ariaLabel() ?? null"
    >
      <ng-content />
    </nav>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Pagination {
  readonly debug = input<boolean>();
  readonly page = input<number>();
  readonly defaultPage = input<number>();
  readonly pageCount = input<number>();
  readonly total = input<number>();
  readonly pageSize = input<number>();
  readonly siblings = input<number>();
  readonly boundaries = input<number>();
  readonly getHref = input<PaginationOptions["getHref"]>();
  readonly disabled = input<boolean>();
  readonly controller = input<PaginationOptions["controller"]>();
  readonly ariaLabel = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});
  readonly onPageChange = output<number>();
  readonly onBeforePageChange = output<unknown>();

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-pagination", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface PaginationContentProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-pagination-content",
  imports: [UiPaginationList],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <ul uiPaginationList [attr.class]="rootClass()" [attr.style]="styleText()">
      <ng-content />
    </ul>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginationContent {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-pagination__content", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface PaginationItemProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-pagination-item",
  imports: [UiPaginationItem],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <li uiPaginationItem [attr.class]="rootClass()" [attr.style]="styleText()">
      <ng-content />
    </li>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginationItem {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-pagination__item", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface PaginationLinkProps {
  page: number;
  /** Marks the current page and points `aria-current` at it. */
  isActive?: boolean;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-pagination-link",
  imports: [UiPaginationLink],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <a
      uiPaginationLink
      [page]="page()"
      [attr.data-active]="isActive() ? 'true' : null"
      [attr.aria-current]="isActive() ? 'page' : null"
      [attr.class]="rootClass()"
      [attr.style]="styleText()"
    >
      <ng-content />
    </a>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginationLink {
  readonly page = input.required<number>();
  readonly isActive = input(false);
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-pagination__link", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface PaginationPreviousProps {
  ariaLabel?: string;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-pagination-previous",
  imports: [UiPaginationPrevious],
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (asLink()) {
      <a
        uiPaginationPrevious
        [attr.aria-label]="resolvedAriaLabel()"
        [attr.class]="rootClass()"
        [attr.style]="styleText()"
      >
        <ng-content />
      </a>
    } @else {
      <button
        uiPaginationPrevious
        type="button"
        [attr.aria-label]="resolvedAriaLabel()"
        [attr.class]="rootClass()"
        [attr.style]="styleText()"
      >
        <ng-content />
      </button>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginationPrevious {
  private readonly ui = inject(UiPagination, { optional: true });

  readonly ariaLabel = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly asLink = computed(() => !!this.ui?.getHref());
  protected readonly resolvedAriaLabel = computed(() => this.ariaLabel() ?? "Previous page");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-pagination__previous", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface PaginationNextProps {
  ariaLabel?: string;
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-pagination-next",
  imports: [UiPaginationNext],
  styles: [":where(:host) { display: contents; }"],
  template: `
    @if (asLink()) {
      <a
        uiPaginationNext
        [attr.aria-label]="resolvedAriaLabel()"
        [attr.class]="rootClass()"
        [attr.style]="styleText()"
      >
        <ng-content />
      </a>
    } @else {
      <button
        uiPaginationNext
        type="button"
        [attr.aria-label]="resolvedAriaLabel()"
        [attr.class]="rootClass()"
        [attr.style]="styleText()"
      >
        <ng-content />
      </button>
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginationNext {
  private readonly ui = inject(UiPagination, { optional: true });

  readonly ariaLabel = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly asLink = computed(() => !!this.ui?.getHref());
  protected readonly resolvedAriaLabel = computed(() => this.ariaLabel() ?? "Next page");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-pagination__next", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}

export interface PaginationEllipsisProps {
  unstyled?: boolean;
  className?: string;
  style?: CssStyle;
}

@Component({
  selector: "dz-pagination-ellipsis",
  imports: [UiPaginationEllipsis],
  styles: [":where(:host) { display: contents; }"],
  template: `
    <span uiPaginationEllipsis [attr.class]="rootClass()" [attr.style]="styleText()">
      <ng-content />
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PaginationEllipsis {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly style = input<CssStyle>({});

  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-pagination__ellipsis", this.className()),
  );
  protected readonly styleText = computed(() => cssText(this.style()));
}
