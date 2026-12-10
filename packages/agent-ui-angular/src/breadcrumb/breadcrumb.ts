import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  signal,
  viewChild,
} from "@angular/core";
import type { AfterContentInit } from "@angular/core";
import { cn } from "@danzatsu/agent-ui-core/lib/cn";
import "@danzatsu/agent-ui-core/css/breadcrumb/breadcrumb.css";

const HOST = ":where(:host) { display: contents; }";

export interface BreadcrumbProps {
  /** Drops every `ui-*` class, keeping only the caller's own. */
  unstyled?: boolean;
  className?: string;
}

/**
 * shadcn-shaped breadcrumb: the trail of pages that leads to the current one.
 */
@Component({
  selector: "dz-breadcrumb",
  styles: [HOST],
  template: `<nav aria-label="breadcrumb" [attr.class]="rootClass()"><ng-content /></nav>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Breadcrumb {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-breadcrumb", this.className()),
  );
}

export interface BreadcrumbListProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-breadcrumb-list",
  styles: [HOST],
  template: `<ol [attr.class]="rootClass()">
    <ng-content />
  </ol>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreadcrumbList {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-breadcrumb__list", this.className()),
  );
}

export interface BreadcrumbItemProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-breadcrumb-item",
  styles: [HOST],
  template: `<li [attr.class]="rootClass()"><ng-content /></li>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreadcrumbItem {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-breadcrumb__item", this.className()),
  );
}

export interface BreadcrumbLinkProps {
  href?: string;
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-breadcrumb-link",
  styles: [HOST],
  template: `<a [attr.href]="href() ?? null" [attr.class]="rootClass()"><ng-content /></a>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreadcrumbLink {
  readonly href = input<string>();
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-breadcrumb__link", this.className()),
  );
}

export interface BreadcrumbPageProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-breadcrumb-page",
  styles: [HOST],
  template: `
    <span aria-disabled="true" aria-current="page" [attr.class]="rootClass()">
      <ng-content />
    </span>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreadcrumbPage {
  readonly unstyled = input(false);
  readonly className = input("");
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-breadcrumb__page", this.className()),
  );
}

export interface BreadcrumbSeparatorProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-breadcrumb-separator",
  styles: [HOST],
  template: `
    <li role="presentation" aria-hidden="true" #separator [attr.class]="rootClass()">
      @if (!hasContent()) {
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          aria-hidden="true"
          data-dz-default
        >
          <path d="M9 18l6-6-6-6" />
        </svg>
      }
      <ng-content />
    </li>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreadcrumbSeparator implements AfterContentInit {
  readonly unstyled = input(false);
  readonly className = input("");

  private readonly separator = viewChild<ElementRef<HTMLElement>>("separator");
  protected readonly hasContent = signal(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-breadcrumb__separator", this.className()),
  );

  ngAfterContentInit(): void {
    const element = this.separator()?.nativeElement;
    if (!element) return;
    const projected = Array.from(element.childNodes).filter((node) => {
      if (node.nodeType === 1) {
        return !(node as Element).hasAttribute("data-dz-default");
      }
      return node.nodeType === 3 && (node.textContent ?? "").trim() !== "";
    });
    this.hasContent.set(projected.length > 0);
  }
}

export interface BreadcrumbEllipsisProps {
  unstyled?: boolean;
  className?: string;
}

@Component({
  selector: "dz-breadcrumb-ellipsis",
  styles: [HOST],
  template: `<span role="presentation" aria-hidden="true" #ellipsis [attr.class]="rootClass()">
    @if (!hasContent()) {
      …
    }
    <ng-content
  /></span>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BreadcrumbEllipsis implements AfterContentInit {
  readonly unstyled = input(false);
  readonly className = input("");

  private readonly ellipsis = viewChild<ElementRef<HTMLElement>>("ellipsis");
  protected readonly hasContent = signal(false);
  protected readonly rootClass = computed(() =>
    this.unstyled() ? this.className() : cn("ui-breadcrumb__ellipsis", this.className()),
  );

  ngAfterContentInit(): void {
    const element = this.ellipsis()?.nativeElement;
    if (!element) return;
    // The default "…" is one text node of the template; anything projected comes after it.
    const nodes = Array.from(element.childNodes).filter(
      (node) =>
        node.nodeType === 1 || (node.nodeType === 3 && (node.textContent ?? "").trim() !== ""),
    );
    this.hasContent.set(nodes.length > 1);
  }
}
