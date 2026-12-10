import { defineComponent, h } from "vue";
import {
  Breadcrumb,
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
                default: () =>
                  h(BreadcrumbLink, { href: "#projects" }, { default: () => "Projects" }),
              }),
              h(BreadcrumbSeparator),
              h(BreadcrumbItem, null, {
                default: () =>
                  h(
                    BreadcrumbLink,
                    { href: "#projects/billing" },
                    {
                      default: () => "Billing",
                    },
                  ),
              }),
              h(BreadcrumbSeparator),
              h(BreadcrumbItem, null, {
                default: () => h(BreadcrumbPage, null, { default: () => "Sync run" }),
              }),
            ],
          }),
      });
  },
});
