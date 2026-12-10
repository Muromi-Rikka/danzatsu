import { defineComponent, h } from "vue";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@danzatsu/agent-ui-vue/sidebar";

const items = ["Inbox", "Runs", "Reviews"];

export default defineComponent({
  name: "Example",
  setup() {
    return () =>
      h(
        "div",
        {
          style: {
            width: "100%",
            maxWidth: "720px",
            height: "320px",
            overflow: "hidden",
            border: "1px solid #e5e5e5",
            borderRadius: "10px",
          },
        },
        [
          h(SidebarProvider, null, {
            default: () => [
              h(Sidebar, null, {
                default: () => [
                  h(SidebarHeader, null, {
                    default: () =>
                      h(
                        "span",
                        { style: { fontSize: "13px", fontWeight: 600, padding: "4px 8px" } },
                        "Danzatsu",
                      ),
                  }),
                  h(SidebarContent, null, {
                    default: () =>
                      h(SidebarGroup, null, {
                        default: () => [
                          h(SidebarGroupLabel, null, { default: () => "Workspace" }),
                          h(SidebarGroupContent, null, {
                            default: () =>
                              h(SidebarMenu, null, {
                                default: () =>
                                  items.map((item, index) =>
                                    h(
                                      SidebarMenuItem,
                                      { key: item },
                                      {
                                        default: () =>
                                          h(
                                            SidebarMenuButton,
                                            { isActive: index === 0 },
                                            {
                                              default: () => item,
                                            },
                                          ),
                                      },
                                    ),
                                  ),
                              }),
                          }),
                        ],
                      }),
                  }),
                ],
              }),
              h(SidebarInset, null, {
                default: () =>
                  h(
                    "div",
                    {
                      style: {
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                        padding: "16px",
                      },
                    },
                    [
                      h(SidebarTrigger),
                      h(
                        "span",
                        { style: { fontSize: "14px", fontWeight: 600 } },
                        "Background tasks",
                      ),
                    ],
                  ),
              }),
            ],
          }),
        ],
      );
  },
});
