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
  name: "DzPage",
  setup() {
    return () =>
      h(
        Breadcrumb,
        { style: { width: "100%", maxWidth: "520px" } },
        {
          default: () =>
            h(BreadcrumbList, null, {
              default: () => [
                h(BreadcrumbItem, null, {
                  default: () => h(BreadcrumbLink, { href: "#home" }, { default: () => "Home" }),
                }),
                h(BreadcrumbSeparator),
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
        },
      );
  },
});
