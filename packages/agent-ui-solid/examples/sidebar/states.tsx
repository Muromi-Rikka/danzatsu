import { For } from "solid-js";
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
} from "@danzatsu/agent-ui-solid/sidebar";

const items = [
  { label: "Inbox", badge: "3" },
  { label: "Runs", badge: "12" },
  { label: "Reviews", badge: "" },
];

export default function Example() {
  return (
    <div
      style={{
        width: "100%",
        "max-width": "720px",
        height: "320px",
        overflow: "hidden",
        border: "1px solid #e5e5e5",
        "border-radius": "10px",
      }}
    >
      <SidebarProvider collapsible="icon" side="right">
        <Sidebar>
          <SidebarHeader>
            <span style={{ "font-size": "13px", "font-weight": 600, padding: "4px 8px" }}>
              Danzatsu
            </span>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Workspace</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  <For each={items}>
                    {(item, index) => (
                      <SidebarMenuItem>
                        <SidebarMenuButton
                          isActive={index() === 1}
                          variant="outline"
                          tooltip={item.label}
                        >
                          {item.label}
                        </SidebarMenuButton>
                        {item.badge ? <SidebarMenuBadge>{item.badge}</SidebarMenuBadge> : null}
                        <SidebarMenuAction showOnHover aria-label={`More ${item.label}`}>
                          ⋯
                        </SidebarMenuAction>
                      </SidebarMenuItem>
                    )}
                  </For>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter>
            <span style={{ "font-size": "12px", padding: "4px 8px", color: "#71717a" }}>
              2 agents online
            </span>
          </SidebarFooter>
          <SidebarRail />
        </Sidebar>
        <SidebarInset>
          <div style={{ display: "flex", "align-items": "center", gap: "10px", padding: "16px" }}>
            <SidebarTrigger />
            <span style={{ "font-size": "14px", "font-weight": 600 }}>
              Icon-collapsed, right side
            </span>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
