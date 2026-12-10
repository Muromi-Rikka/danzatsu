import { defineComponent, h } from "vue";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@danzatsu/agent-ui-vue/sidebar";

const items = [
  { label: "Inbox", badge: "3" },
  { label: "Runs", badge: "12" },
  { label: "Reviews", badge: "" },
];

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
          h(
            SidebarProvider,
            { collapsible: "icon", side: "right" },
            {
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
                                        { key: item.label },
                                        {
                                          default: () => [
                                            h(
                                              SidebarMenuButton,
                                              {
                                                isActive: index === 1,
                                                variant: "outline",
                                                tooltip: item.label,
                                              },
                                              { default: () => item.label },
                                            ),
                                            item.badge
                                              ? h(SidebarMenuBadge, null, {
                                                  default: () => item.badge,
                                                })
                                              : null,
                                            h(
                                              SidebarMenuAction,
                                              {
                                                showOnHover: true,
                                                "aria-label": `More ${item.label}`,
                                              },
                                              { default: () => "⋯" },
                                            ),
                                          ],
                                        },
                                      ),
                                    ),
                                }),
                            }),
                          ],
                        }),
                    }),
                    h(SidebarFooter, null, {
                      default: () =>
                        h(
                          "span",
                          { style: { fontSize: "12px", padding: "4px 8px", color: "#71717a" } },
                          "2 agents online",
                        ),
                    }),
                    h(SidebarRail),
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
                          "Icon-collapsed, right side",
                        ),
                      ],
                    ),
                }),
              ],
            },
          ),
        ],
      );
  },
});
