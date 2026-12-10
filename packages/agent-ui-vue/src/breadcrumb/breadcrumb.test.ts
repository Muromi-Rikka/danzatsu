import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import { h } from "vue";
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "./breadcrumb";

describe("Breadcrumb", () => {
  it("renders a labelled nav with a list of links", () => {
    render(Breadcrumb, {
      slots: {
        default: () =>
          h(BreadcrumbList, null, () => [
            h(BreadcrumbItem, null, () =>
              h(BreadcrumbLink, { href: "/components" }, () => "Components"),
            ),
            h(BreadcrumbSeparator),
            h(BreadcrumbItem, null, () => h(BreadcrumbPage, null, () => "Breadcrumb")),
          ]),
      },
    });
    const nav = screen.getByRole("navigation");
    expect(nav.className).toBe("ui-breadcrumb");
    expect(nav.getAttribute("aria-label")).toBe("breadcrumb");
    expect(screen.getByRole("link", { name: "Components" }).className).toBe("ui-breadcrumb__link");
    expect(screen.getByRole("link", { name: "Components" }).getAttribute("href")).toBe(
      "/components",
    );
    expect(screen.getByText("Components").closest("li")?.className).toBe("ui-breadcrumb__item");
    expect(screen.getByRole("list").className).toBe("ui-breadcrumb__list");
  });

  it("marks the current page", () => {
    render(Breadcrumb, {
      slots: {
        default: () =>
          h(BreadcrumbList, null, () =>
            h(BreadcrumbItem, null, () => h(BreadcrumbPage, null, () => "Current")),
          ),
      },
    });
    const page = screen.getByText("Current");
    expect(page.className).toBe("ui-breadcrumb__page");
    expect(page.getAttribute("aria-current")).toBe("page");
  });

  it("renders a decorative separator and an ellipsis", () => {
    const mounted = render(Breadcrumb, {
      slots: {
        default: () =>
          h(BreadcrumbList, null, () => [h(BreadcrumbSeparator), h(BreadcrumbEllipsis)]),
      },
    });
    const container = mounted.container;
    const separator = container.querySelector("li");
    expect(separator?.getAttribute("aria-hidden")).toBe("true");
    expect(separator?.querySelector("svg")).not.toBeNull();
    expect(screen.getByText("…").getAttribute("aria-hidden")).toBe("true");
  });

  it("drops every ui- class when unstyled", () => {
    render(Breadcrumb, {
      props: { unstyled: true, className: "own" },
      slots: {
        default: () =>
          h(BreadcrumbList, { unstyled: true, className: "own-list" }, () =>
            h(BreadcrumbItem, { unstyled: true, className: "own-item" }, () =>
              h(BreadcrumbPage, { unstyled: true, className: "own-page" }, () => "Current"),
            ),
          ),
      },
    });
    expect(screen.getByRole("navigation").className).toBe("own");
    expect(screen.getByRole("list").className).toBe("own-list");
    expect(screen.getByText("Current").className).toBe("own-page");
    expect(screen.getByText("Current").closest("li")?.className).toBe("own-item");
  });

  it("uses the caller's separator instead of the default icon", () => {
    const mounted = render(Breadcrumb, {
      slots: {
        default: () => h(BreadcrumbList, null, () => h(BreadcrumbSeparator, null, () => "/")),
      },
    });
    const separator = mounted.container.querySelector("li");
    expect(separator?.textContent?.trim()).toBe("/");
    expect(separator?.querySelector("svg")).toBeNull();
  });
});
