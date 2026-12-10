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
  name: "Example",
  setup() {
    return () =>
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
                        ],
                      }),
                    ],
                  },
                ),
                h(
                  NavigationMenuItem,
                  { value: "docs" },
                  {
                    default: () =>
                      h(NavigationMenuLink, { href: "/docs" }, { default: () => "Docs" }),
                  },
                ),
              ],
            }),
            h(NavigationMenuViewport),
          ],
        },
      );
  },
});
