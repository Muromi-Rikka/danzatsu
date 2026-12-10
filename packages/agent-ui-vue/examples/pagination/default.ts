import { defineComponent, h } from "vue";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@danzatsu/agent-ui-vue/pagination";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        Pagination,
        { page: 2, pageCount: 5, "aria-label": "Runs" },
        {
          default: () =>
            h(PaginationContent, null, {
              default: () => [
                h(PaginationItem, null, { default: () => h(PaginationPrevious) }),
                h(PaginationItem, null, { default: () => h(PaginationLink, { page: 1 }) }),
                h(PaginationItem, null, {
                  default: () => h(PaginationLink, { page: 2, isActive: true }),
                }),
                h(PaginationItem, null, { default: () => h(PaginationLink, { page: 3 }) }),
                h(PaginationItem, null, { default: () => h(PaginationEllipsis) }),
                h(PaginationItem, null, { default: () => h(PaginationLink, { page: 5 }) }),
                h(PaginationItem, null, { default: () => h(PaginationNext) }),
              ],
            }),
        },
      );
  },
});
