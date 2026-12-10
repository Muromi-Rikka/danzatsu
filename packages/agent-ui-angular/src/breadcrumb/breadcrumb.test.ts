import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./breadcrumb";

@Component({
  selector: "dz-breadcrumb-test",
  imports: [
    Breadcrumb,
    BreadcrumbList,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbPage,
    BreadcrumbSeparator,
    BreadcrumbEllipsis,
  ],
  template: `
    <dz-breadcrumb [unstyled]="unstyled()" [className]="className()">
      <dz-breadcrumb-list [unstyled]="unstyled()" [className]="listClass()">
        <dz-breadcrumb-item [unstyled]="unstyled()" [className]="itemClass()">
          <dz-breadcrumb-link href="/components">Components</dz-breadcrumb-link>
        </dz-breadcrumb-item>
        <dz-breadcrumb-separator [unstyled]="unstyled()" />
        <dz-breadcrumb-item [unstyled]="unstyled()" [className]="itemClass()">
          <dz-breadcrumb-page [unstyled]="unstyled()" [className]="pageClass()">
            Breadcrumb
          </dz-breadcrumb-page>
        </dz-breadcrumb-item>
      </dz-breadcrumb-list>
    </dz-breadcrumb>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class TestHost {
  readonly unstyled = input(false);
  readonly className = input("");
  readonly listClass = input("");
  readonly itemClass = input("");
  readonly pageClass = input("");
}

@Component({
  selector: "dz-breadcrumb-parts-test",
  imports: [Breadcrumb, BreadcrumbList, BreadcrumbSeparator, BreadcrumbEllipsis],
  template: `
    <dz-breadcrumb>
      <dz-breadcrumb-list>
        <dz-breadcrumb-separator />
        <dz-breadcrumb-ellipsis />
      </dz-breadcrumb-list>
    </dz-breadcrumb>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class PartsHost {}

@Component({
  selector: "dz-breadcrumb-custom-test",
  imports: [Breadcrumb, BreadcrumbList, BreadcrumbSeparator],
  template: `
    <dz-breadcrumb>
      <dz-breadcrumb-list>
        <dz-breadcrumb-separator>/</dz-breadcrumb-separator>
      </dz-breadcrumb-list>
    </dz-breadcrumb>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class CustomSeparatorHost {}

function render() {
  const fixture = TestBed.createComponent(TestHost);
  fixture.detectChanges();
  return fixture;
}

describe("Breadcrumb", () => {
  it("renders a labelled nav with a list of links", () => {
    const fixture = render();
    const element = fixture.nativeElement as HTMLElement;
    const nav = element.querySelector("nav") as HTMLElement;
    expect(nav.className).toBe("ui-breadcrumb");
    expect(nav.getAttribute("aria-label")).toBe("breadcrumb");
    const link = element.querySelector("a.ui-breadcrumb__link") as HTMLAnchorElement;
    expect(link.textContent?.trim()).toBe("Components");
    expect(link.getAttribute("href")).toBe("/components");
    expect(link.closest("li")?.className).toBe("ui-breadcrumb__item");
    expect(element.querySelector("ol")?.className).toBe("ui-breadcrumb__list");
  });

  it("marks the current page", () => {
    const fixture = render();
    const page = (fixture.nativeElement as HTMLElement).querySelector(
      ".ui-breadcrumb__page",
    ) as HTMLElement;
    expect(page.textContent?.trim()).toBe("Breadcrumb");
    expect(page.getAttribute("aria-current")).toBe("page");
    expect(page.getAttribute("aria-disabled")).toBe("true");
  });

  it("renders a decorative separator and an ellipsis", () => {
    const fixture = TestBed.createComponent(PartsHost);
    fixture.detectChanges();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const separator = element.querySelector("li.ui-breadcrumb__separator") as HTMLElement;
    expect(separator.getAttribute("role")).toBe("presentation");
    expect(separator.getAttribute("aria-hidden")).toBe("true");
    expect(separator.querySelector("svg")).not.toBeNull();
    expect(separator.querySelector("path")?.getAttribute("d")).toBe("M9 18l6-6-6-6");

    const ellipsis = element.querySelector(".ui-breadcrumb__ellipsis") as HTMLElement;
    expect(ellipsis.getAttribute("aria-hidden")).toBe("true");
    expect(ellipsis.textContent?.trim()).toBe("…");
  });

  it("drops every ui- class when unstyled", () => {
    const fixture = render();
    fixture.componentRef.setInput("unstyled", true);
    fixture.componentRef.setInput("className", "own");
    fixture.componentRef.setInput("listClass", "own-list");
    fixture.componentRef.setInput("itemClass", "own-item");
    fixture.componentRef.setInput("pageClass", "own-page");
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector("nav")?.className).toBe("own");
    expect(element.querySelector("ol")?.className).toBe("own-list");
    expect(element.querySelector(".own-page")?.className).toBe("own-page");
    expect(element.querySelector(".own-page")?.closest("li")?.className).toBe("own-item");
  });

  it("uses the caller's separator instead of the default icon", () => {
    const fixture = TestBed.createComponent(CustomSeparatorHost);
    fixture.detectChanges();
    fixture.detectChanges();
    const separator = (fixture.nativeElement as HTMLElement).querySelector(
      "li.ui-breadcrumb__separator",
    ) as HTMLElement;
    expect(separator.textContent?.trim()).toBe("/");
    expect(separator.querySelector("svg")).toBeNull();
  });
});
