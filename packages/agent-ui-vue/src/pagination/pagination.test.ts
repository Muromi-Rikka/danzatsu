import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/vue";
import { render } from "../test-utils";
import userEvent from "@testing-library/user-event";
import { defineComponent, h, type PropType } from "vue";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "./pagination";

const Example = defineComponent({
  props: {
    onPageChange: { type: Function as PropType<(page: number) => void>, default: undefined },
  },
  setup(props) {
    return () =>
      h(
        Pagination,
        {
          page: 2,
          pageCount: 5,
          getHref: (page: number) => `/page/${page}`,
          onPageChange: props.onPageChange,
          "aria-label": "Pagination",
        },
        {
          default: () =>
            h(PaginationContent, null, () => [
              h(PaginationItem, null, () => h(PaginationPrevious)),
              h(PaginationItem, null, () => h(PaginationLink, { page: 1 })),
              h(PaginationItem, null, () => h(PaginationLink, { page: 2, isActive: true })),
              h(PaginationItem, null, () => h(PaginationLink, { page: 3 })),
              h(PaginationItem, null, () => h(PaginationEllipsis)),
              h(PaginationItem, null, () => h(PaginationNext)),
            ]),
        },
      );
  },
});

describe("Pagination", () => {
  it("renders navigation, list, item and link classes", () => {
    render(Example);
    const nav = screen.getByRole("navigation", { name: "Pagination" });
    expect(nav.className).toBe("ui-pagination");
    expect(nav.querySelector(".ui-pagination__content")).not.toBeNull();
    expect(nav.querySelector(".ui-pagination__item")).not.toBeNull();
    expect(screen.getByRole("link", { name: "3" }).className).toBe("ui-pagination__link");
  });

  it("marks the active page with data-active and aria-current", () => {
    render(Example);
    const active = screen.getByRole("link", { name: "2" });
    expect(active.getAttribute("data-active")).toBe("true");
    expect(active.getAttribute("aria-current")).toBe("page");
    expect(active.getAttribute("href")).toBe("/page/2");
    expect(screen.getByRole("link", { name: "3" }).hasAttribute("data-active")).toBe(false);
  });

  it("keeps the page link an anchor even without getHref", () => {
    // React's `PaginationLink` defaults to an `<a>` and only the steps stay buttons; the
    // wrapper has to carry the same tag so the two render identical boxes.
    render(Pagination, {
      props: { page: 1, pageCount: 3, "aria-label": "Pagination" },
      slots: {
        default: () =>
          h(PaginationContent, null, () =>
            h(PaginationItem, null, () => h(PaginationLink, { page: 2 }, () => "2")),
          ),
      },
    });
    const link = document.querySelector(".ui-pagination__link") as HTMLElement;
    expect(link.tagName).toBe("A");
    expect(link.hasAttribute("href")).toBe(false);
  });

  it("changes the page from a link and from Next", async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    render(Example, { props: { onPageChange } });
    await user.click(screen.getByRole("link", { name: "3" }));
    expect(onPageChange).toHaveBeenCalled();
    await user.click(screen.getByRole("link", { name: "Next page" }));
    expect(onPageChange).toHaveBeenCalled();
  });

  it("drops ui- classes when unstyled", () => {
    render(Pagination, {
      props: {
        page: 1,
        pageCount: 3,
        "aria-label": "Pagination",
        unstyled: true,
        className: "own-nav",
      },
      slots: {
        default: () =>
          h(PaginationContent, { unstyled: true, className: "own-list" }, () =>
            h(PaginationItem, { unstyled: true, className: "own-item" }, () =>
              h(PaginationLink, { page: 1, unstyled: true, className: "own-link" }, () => "1"),
            ),
          ),
      },
    });
    expect(screen.getByRole("navigation", { name: "Pagination" }).className).toBe("own-nav");
    expect(document.querySelector(".own-list")?.className).toBe("own-list");
  });
});
