import { describe, expect, it } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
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
    render(() => (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink href="/components">Components</BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>Breadcrumb</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    ));
    flush();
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
    render(() => (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>Current</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    ));
    flush();
    const page = screen.getByText("Current");
    expect(page.className).toBe("ui-breadcrumb__page");
    expect(page.getAttribute("aria-current")).toBe("page");
  });

  it("renders a decorative separator and an ellipsis", () => {
    const { container } = render(() => (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbSeparator />
          <BreadcrumbEllipsis />
        </BreadcrumbList>
      </Breadcrumb>
    ));
    flush();
    const separator = container.querySelector("li");
    expect(separator?.getAttribute("aria-hidden")).toBe("true");
    expect(separator?.querySelector("svg")).not.toBeNull();
    expect(screen.getByText("…").getAttribute("aria-hidden")).toBe("true");
  });

  it("drops every ui- class when unstyled", () => {
    render(() => (
      <Breadcrumb unstyled class="own">
        <BreadcrumbList unstyled class="own-list">
          <BreadcrumbItem unstyled class="own-item">
            <BreadcrumbPage unstyled class="own-page">
              Current
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    ));
    flush();
    expect(screen.getByRole("navigation").className).toBe("own");
    expect(screen.getByRole("list").className).toBe("own-list");
    expect(screen.getByText("Current").className).toBe("own-page");
    expect(screen.getByText("Current").closest("li")?.className).toBe("own-item");
  });

  it("uses the caller's separator instead of the default icon", () => {
    const { container } = render(() => (
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbSeparator>/</BreadcrumbSeparator>
        </BreadcrumbList>
      </Breadcrumb>
    ));
    flush();
    const separator = container.querySelector("li");
    expect(separator?.textContent?.trim()).toBe("/");
    expect(separator?.querySelector("svg")).toBeNull();
  });

  it("reacts when the class prop changes after render", () => {
    const [extra, setExtra] = createSignal("first");
    render(() => (
      <Breadcrumb class={extra()}>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbPage>Current</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    ));
    flush();
    const nav = screen.getByRole("navigation");
    expect(nav.className).toBe("ui-breadcrumb first");
    setExtra("second");
    flush();
    expect(nav.className).toBe("ui-breadcrumb second");
  });
});
