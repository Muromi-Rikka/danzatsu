import { defineComponent, h } from "vue";
import {
  Breadcrumb,
  BreadcrumbEllipsis,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@danzatsu/agent-ui-vue/breadcrumb";

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(Breadcrumb, null, {
        default: () =>
          h(BreadcrumbList, null, {
            default: () => [
              h(BreadcrumbItem, null, {
                default: () => h(BreadcrumbLink, { href: "#home" }, { default: () => "Home" }),
              }),
              h(BreadcrumbSeparator),
              h(BreadcrumbItem, null, { default: () => h(BreadcrumbEllipsis) }),
              h(BreadcrumbSeparator),
              h(BreadcrumbItem, null, {
                default: () => h(BreadcrumbLink, { href: "#traces" }, { default: () => "Traces" }),
              }),
              h(BreadcrumbSeparator),
              h(BreadcrumbItem, null, {
                default: () => h(BreadcrumbPage, null, { default: () => "Run 482" }),
              }),
            ],
          }),
      });
  },
});
