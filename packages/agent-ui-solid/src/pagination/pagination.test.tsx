import { describe, expect, it, vi } from "vitest";
import { createSignal, flush } from "solid-js";
import { render, screen } from "@solidjs/testing-library";
import userEvent from "@testing-library/user-event";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "./pagination";

function Example(props: { page?: number; onPageChange?: (page: number) => void }) {
  const page = () => props.page ?? 2;
  return (
    <Pagination
      page={page()}
      pageCount={5}
      getHref={(pageNumber: number) => `/page/${pageNumber}`}
      onPageChange={props.onPageChange}
      aria-label="Pagination"
    >
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink page={1} isActive={page() === 1} />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink page={2} isActive={page() === 2} />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink page={3} isActive={page() === 3} />
        </PaginationItem>
        <PaginationItem>
          <PaginationEllipsis />
        </PaginationItem>
        <PaginationItem>
          <PaginationNext />
        </PaginationItem>
      </PaginationContent>
    </Pagination>
  );
}

describe("Pagination", () => {
  it("renders navigation, list, item and link classes", () => {
    render(() => <Example />);
    flush();
    const nav = screen.getByRole("navigation", { name: "Pagination" });
    expect(nav.className).toBe("ui-pagination");
    expect(nav.querySelector(".ui-pagination__content")).not.toBeNull();
    expect(nav.querySelector(".ui-pagination__item")).not.toBeNull();
    expect(screen.getByRole("link", { name: "3" }).className).toBe("ui-pagination__link");
  });

  it("marks the active page with data-active and aria-current", () => {
    render(() => <Example />);
    flush();
    const active = screen.getByRole("link", { name: "2" });
    expect(active.getAttribute("data-active")).toBe("true");
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(active.getAttribute("href")).toBe("/page/2");
    expect(screen.getByRole("link", { name: "3" }).hasAttribute("data-active")).toBe(false);
  });

  it("changes the page from a link and from Next", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(() => <Example onPageChange={onPageChange} />);
    flush();
    await user.click(screen.getByRole("link", { name: "3" }));
    expect(onPageChange).toHaveBeenCalled();
    await user.click(screen.getByRole("link", { name: "Next page" }));
    expect(onPageChange).toHaveBeenCalled();
  });

  it("drops ui- classes when unstyled", () => {
    render(() => (
      <Pagination page={1} pageCount={3} aria-label="Pagination" unstyled class="own-nav">
        <PaginationContent unstyled class="own-list">
          <PaginationItem unstyled class="own-item">
            <PaginationLink page={1} unstyled class="own-link">
              1
            </PaginationLink>
          </PaginationItem>
        </PaginationContent>
      </Pagination>
    ));
    flush();
    expect(screen.getByRole("navigation", { name: "Pagination" }).className).toBe("own-nav");
    expect(document.querySelector(".own-list")?.className).toBe("own-list");
  });

  it("moves the active marker when the controlled page changes", () => {
    const [page, setPage] = createSignal(2);
    render(() => <Example page={page()} onPageChange={setPage} />);
    flush();
    expect(screen.getByRole("link", { name: "2" }).getAttribute("data-active")).toBe("true");
    setPage(3);
    flush();
    expect(screen.getByRole("link", { name: "3" }).getAttribute("data-active")).toBe("true");
    expect(screen.getByRole("link", { name: "2" }).hasAttribute("data-active")).toBe(false);
  });
});
