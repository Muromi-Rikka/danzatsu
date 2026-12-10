import { defineComponent, h } from "vue";
import {
  Pagination,
  PaginationContent,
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
        { page: 5, pageCount: 5, "aria-label": "Runs" },
        {
          default: () =>
            h(PaginationContent, null, {
              default: () => [
                h(PaginationItem, null, { default: () => h(PaginationPrevious) }),
                h(PaginationItem, null, { default: () => h(PaginationLink, { page: 3 }) }),
                h(PaginationItem, null, { default: () => h(PaginationLink, { page: 4 }) }),
                h(PaginationItem, null, {
                  default: () => h(PaginationLink, { page: 5, isActive: true }),
                }),
                h(PaginationItem, null, { default: () => h(PaginationNext) }),
              ],
            }),
        },
      );
  },
});
