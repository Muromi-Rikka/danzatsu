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
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { width: "100%", maxWidth: "440px" } }, [
        h(
          Pagination,
          { page: 3, pageCount: 6, "aria-label": "Runs" },
          {
            default: () =>
              h(PaginationContent, null, {
                default: () => [
                  h(PaginationItem, null, { default: () => h(PaginationPrevious) }),
                  h(PaginationItem, null, { default: () => h(PaginationLink, { page: 1 }) }),
                  h(PaginationItem, null, { default: () => h(PaginationLink, { page: 2 }) }),
                  h(PaginationItem, null, {
                    default: () => h(PaginationLink, { page: 3, isActive: true }),
                  }),
                  h(PaginationItem, null, { default: () => h(PaginationLink, { page: 4 }) }),
                  h(PaginationItem, null, { default: () => h(PaginationEllipsis) }),
                  h(PaginationItem, null, { default: () => h(PaginationLink, { page: 6 }) }),
                  h(PaginationItem, null, { default: () => h(PaginationNext) }),
                ],
              }),
          },
        ),
      ]);
  },
});
