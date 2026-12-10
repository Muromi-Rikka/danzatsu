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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@danzatsu/agent-ui-vue/sidebar";

const groups = [
  {
    label: "Workspace",
    items: [
      { label: "Inbox", badge: "3", active: true },
      { label: "Runs", badge: "12", active: false },
      { label: "Reviews", badge: "", active: false },
    ],
  },
  {
    label: "Agents",
    items: [
      { label: "Fleet", badge: "", active: false },
      { label: "Checkpoints", badge: "2", active: false },
      { label: "Budgets", badge: "", active: false },
    ],
  },
];

export default defineComponent({
  name: "DzPage",
  setup() {
    return () =>
      h(
        "div",
        {
          style: {
            width: "100%",
            maxWidth: "820px",
            height: "420px",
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
                        { style: { fontSize: "14px", fontWeight: 600, padding: "4px 8px" } },
                        "Danzatsu",
                      ),
                  }),
                  h(SidebarContent, null, {
                    default: () =>
                      groups.map((group) =>
                        h(
                          SidebarGroup,
                          { key: group.label },
                          {
                            default: () => [
                              h(SidebarGroupLabel, null, { default: () => group.label }),
                              h(SidebarGroupContent, null, {
                                default: () =>
                                  h(SidebarMenu, null, {
                                    default: () =>
                                      group.items.map((item) =>
                                        h(
                                          SidebarMenuItem,
                                          { key: item.label },
                                          {
                                            default: () => [
                                              h(
                                                SidebarMenuButton,
                                                { isActive: item.active },
                                                { default: () => item.label },
                                              ),
                                              item.badge
                                                ? h(SidebarMenuBadge, null, {
                                                    default: () => item.badge,
                                                  })
                                                : null,
                                            ],
                                          },
                                        ),
                                      ),
                                  }),
                              }),
                            ],
                          },
                        ),
                      ),
                  }),
                  h(SidebarFooter, null, {
                    default: () =>
                      h(
                        "span",
                        { style: { fontSize: "12px", padding: "4px 8px", color: "#71717a" } },
                        "Llama 5 8B · 4 runs today",
                      ),
                  }),
                ],
              }),
              h(SidebarInset, null, {
                default: () => [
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
                  h(
                    "div",
                    {
                      style: { display: "grid", gap: "10px", padding: "0 16px", fontSize: "13px" },
                    },
                    [
                      h("div", { style: { display: "flex", justifyContent: "space-between" } }, [
                        h("span", null, "Billing sync"),
                        h("span", { style: { color: "#71717a" } }, "Rate limit on Stripe · 3m ago"),
                      ]),
                      h("div", { style: { display: "flex", justifyContent: "space-between" } }, [
                        h("span", null, "Ingest pipeline"),
                        h("span", { style: { color: "#71717a" } }, "Waiting on: which queue?"),
                      ]),
                      h("div", { style: { display: "flex", justifyContent: "space-between" } }, [
                        h("span", null, "Usage page"),
                        h("span", { style: { color: "#71717a" } }, "Deployed · watching errors"),
                      ]),
                    ],
                  ),
                ],
              }),
            ],
          }),
        ],
      );
  },
});
