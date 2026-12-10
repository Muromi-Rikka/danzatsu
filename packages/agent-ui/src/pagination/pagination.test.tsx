import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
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

function Example({ onPageChange }: { onPageChange?: (page: number) => void } = {}) {
  return (
    <Pagination
      page={2}
      pageCount={5}
      getHref={(page: number) => `/page/${page}`}
      onPageChange={onPageChange}
      aria-label="Pagination"
    >
      <PaginationContent>
        <PaginationItem>
          <PaginationPrevious />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink page={1} />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink page={2} isActive />
        </PaginationItem>
        <PaginationItem>
          <PaginationLink page={3} />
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
    render(<Example />);
    const nav = screen.getByRole("navigation", { name: "Pagination" });
    expect(nav.className).toBe("ui-pagination");
    expect(nav.querySelector(".ui-pagination__content")).not.toBeNull();
    expect(nav.querySelector(".ui-pagination__item")).not.toBeNull();
    expect(screen.getByRole("link", { name: "3" }).className).toBe("ui-pagination__link");
  });

  it("marks the active page with data-active and aria-current", () => {
    render(<Example />);
    const active = screen.getByRole("link", { name: "2" });
    expect(active.getAttribute("data-active")).toBe("true");
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(active.getAttribute("href")).toBe("/page/2");
    expect(screen.getByRole("link", { name: "3" }).hasAttribute("data-active")).toBe(false);
  });

  it("changes the page from a link and from Next", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(<Example onPageChange={onPageChange} />);
    await user.click(screen.getByRole("link", { name: "3" }));
    expect(onPageChange).toHaveBeenCalled();
    await user.click(screen.getByRole("link", { name: "Next page" }));
    expect(onPageChange).toHaveBeenCalled();
  });

  it("drops ui- classes when unstyled", () => {
    render(
      <Pagination page={1} pageCount={3} aria-label="Pagination" unstyled className="own-nav">
        <PaginationContent unstyled className="own-list">
          <PaginationItem unstyled className="own-item">
            <PaginationLink page={1} unstyled className="own-link">
              1
            </PaginationLink>
          </PaginationItem>
        </PaginationContent>
      </Pagination>,
    );
    expect(screen.getByRole("navigation", { name: "Pagination" }).className).toBe("own-nav");
    expect(document.querySelector(".own-list")?.className).toBe("own-list");
  });
});
