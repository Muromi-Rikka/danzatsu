import { defineComponent, h } from "vue";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  NavigationMenuViewport,
} from "@danzatsu/agent-ui-vue/navigation-menu";

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h("div", { style: { width: "100%", maxWidth: "440px" } }, [
        h(
          NavigationMenu,
          { "aria-label": "Main" },
          {
            default: () => [
              h(NavigationMenuList, null, {
                default: () => [
                  h(
                    NavigationMenuItem,
                    { value: "product" },
                    {
                      default: () => [
                        h(NavigationMenuTrigger, null, { default: () => "Product" }),
                        h(NavigationMenuContent, null, {
                          default: () => [
                            h(NavigationMenuLink, { href: "/agents" }, { default: () => "Agents" }),
                            h(NavigationMenuLink, { href: "/runs" }, { default: () => "Runs" }),
                            h(NavigationMenuLink, { href: "/traces" }, { default: () => "Traces" }),
                          ],
                        }),
                      ],
                    },
                  ),
                  h(
                    NavigationMenuItem,
                    { value: "docs" },
                    {
                      default: () => [
                        h(NavigationMenuTrigger, null, { default: () => "Docs" }),
                        h(NavigationMenuContent, null, {
                          default: () => [
                            h(
                              NavigationMenuLink,
                              { href: "/docs/intro", current: true },
                              {
                                default: () => "Introduction",
                              },
                            ),
                            h(
                              NavigationMenuLink,
                              { href: "/docs/quickstart" },
                              {
                                default: () => "Quickstart",
                              },
                            ),
                          ],
                        }),
                      ],
                    },
                  ),
                  h(
                    NavigationMenuItem,
                    { value: "pricing" },
                    {
                      default: () =>
                        h(NavigationMenuLink, { href: "/pricing" }, { default: () => "Pricing" }),
                    },
                  ),
                ],
              }),
              h(NavigationMenuViewport),
            ],
          },
        ),
      ]);
  },
});
