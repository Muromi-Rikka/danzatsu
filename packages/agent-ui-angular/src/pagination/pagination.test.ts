import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "./pagination";

@Component({
  selector: "dz-pagination-test",
  imports: [
    Pagination,
    PaginationContent,
    PaginationItem,
    PaginationLink,
    PaginationPrevious,
    PaginationNext,
    PaginationEllipsis,
  ],
  template: `
    <dz-pagination
      [page]="2"
      [pageCount]="5"
      [getHref]="href"
      [unstyled]="unstyled()"
      [className]="rootClass()"
      ariaLabel="Pagination"
      (onPageChange)="onChange($event)"
    >
      <dz-pagination-content [unstyled]="unstyled()" [className]="listClass()">
        <dz-pagination-item [unstyled]="unstyled()" [className]="itemClass()">
          <dz-pagination-previous [unstyled]="unstyled()" />
        </dz-pagination-item>
        <dz-pagination-item [unstyled]="unstyled()" [className]="itemClass()">
          <dz-pagination-link [page]="1" [unstyled]="unstyled()" [className]="linkClass()" />
        </dz-pagination-item>
        <dz-pagination-item [unstyled]="unstyled()" [className]="itemClass()">
          <dz-pagination-link
            [page]="2"
            [isActive]="true"
            [unstyled]="unstyled()"
            [className]="linkClass()"
          />
        </dz-pagination-item>
        <dz-pagination-item [unstyled]="unstyled()" [className]="itemClass()">
          <dz-pagination-link [page]="3" [unstyled]="unstyled()" [className]="linkClass()" />
        </dz-pagination-item>
        <dz-pagination-item [unstyled]="unstyled()" [className]="itemClass()">
          <dz-pagination-ellipsis [unstyled]="unstyled()" />
        </dz-pagination-item>
        <dz-pagination-item [unstyled]="unstyled()" [className]="itemClass()">
          <dz-pagination-next [unstyled]="unstyled()" />
        </dz-pagination-item>
      </dz-pagination-content>
    </dz-pagination>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly href = (page: number) => `/page/${page}`;
  readonly unstyled = input(false);
  readonly rootClass = input("");
  readonly listClass = input("");
  readonly itemClass = input("");
  readonly linkClass = input("");
  readonly onChange = vi.fn();
}

function create() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

describe("Pagination", () => {
  it("renders navigation, list, item and link classes", async () => {
    const fixture = create();
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const nav = element.querySelector(".ui-pagination, .own-nav")!;
    expect(nav.className).toBe("ui-pagination");
    expect(element.querySelector(".ui-pagination__content")).not.toBeNull();
    expect(element.querySelector(".ui-pagination__item")).not.toBeNull();
    const link = element.querySelector<HTMLAnchorElement>("a[href='/page/3']")!;
    expect(link.className).toBe("ui-pagination__link");
    expect(link.textContent).toBe("3");
  });

  it("marks the active page with data-active and aria-current", () => {
    const fixture = create();
    const element = fixture.nativeElement as HTMLElement;
    const active = element.querySelector<HTMLAnchorElement>("a[aria-current='page']")!;
    expect(active.getAttribute("data-active")).toBe("true");
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(active.getAttribute("href")).toBe("/page/2");
    expect(element.querySelector("a[href='/page/3']")!.hasAttribute("data-active")).toBe(false);
  });

  it("keeps the page link an anchor even without getHref", () => {
    // React's `PaginationLink` defaults to an `<a>` and only the steps stay buttons.
    @Component({
      selector: "dz-pagination-plain-test",
      imports: [Pagination, PaginationContent, PaginationItem, PaginationLink],
      template: `
        <dz-pagination [page]="1" [pageCount]="3" ariaLabel="Pagination">
          <dz-pagination-content>
            <dz-pagination-item>
              <dz-pagination-link [page]="2" />
            </dz-pagination-item>
          </dz-pagination-content>
        </dz-pagination>
      `,
      changeDetection: ChangeDetectionStrategy.OnPush,
    })
    class PlainHost {}

    const fixture = TestBed.createComponent(PlainHost);
    fixture.detectChanges();
    const link = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      ".ui-pagination__link",
    )!;
    expect(link.tagName).toBe("A");
    expect(link.hasAttribute("href")).toBe(false);
  });

  it("does not turn the steps into anchors without getHref", () => {
    @Component({
      selector: "dz-pagination-steps-test",
      imports: [Pagination, PaginationContent, PaginationItem, PaginationPrevious],
      template: `
        <dz-pagination [page]="1" [pageCount]="3" ariaLabel="Pagination">
          <dz-pagination-content>
            <dz-pagination-item>
              <dz-pagination-previous />
            </dz-pagination-item>
          </dz-pagination-content>
        </dz-pagination>
      `,
      changeDetection: ChangeDetectionStrategy.OnPush,
    })
    class StepsHost {}

    const fixture = TestBed.createComponent(StepsHost);
    fixture.detectChanges();
    const step = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(
      ".ui-pagination__previous",
    )!;
    expect(step.tagName).toBe("BUTTON");
  });

  it("changes the page from a link and from Next", async () => {
    const fixture = create();
    await userEvent.click(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>("a[href='/page/3']")!,
    );
    expect(fixture.componentInstance.onChange).toHaveBeenCalled();
    await userEvent.click(
      (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>(
        "a[aria-label='Next page']",
      )!,
    );
    expect(fixture.componentInstance.onChange).toHaveBeenCalled();
  });

  it("drops ui- classes when unstyled", () => {
    const fixture = create();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("rootClass", "own-nav");
    fixture.componentRef.setInput("listClass", "own-list");
    fixture.componentRef.setInput("itemClass", "own-item");
    fixture.componentRef.setInput("linkClass", "own-link");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector(".own-nav")!.className).toBe("own-nav");
    expect(element.querySelector(".own-list")?.className).toBe("own-list");
    expect(element.querySelector(".own-link")?.className).toBe("own-link");
    expect(element.querySelector(".ui-pagination__link")).toBeNull();
  });
});
