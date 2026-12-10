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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@danzatsu/agent-ui-solid/sidebar";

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

export default function Page() {
  return (
    <div
      style={{
        width: "100%",
        "max-width": "820px",
        height: "420px",
        overflow: "hidden",
        border: "1px solid #e5e5e5",
        "border-radius": "10px",
      }}
    >
      <SidebarProvider>
        <Sidebar>
          <SidebarHeader>
            <span style={{ "font-size": "14px", "font-weight": 600, padding: "4px 8px" }}>
              Danzatsu
            </span>
          </SidebarHeader>
          <SidebarContent>
            <For each={groups}>
              {(group) => (
                <SidebarGroup>
                  <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                  <SidebarGroupContent>
                    <SidebarMenu>
                      <For each={group.items}>
                        {(item) => (
                          <SidebarMenuItem>
                            <SidebarMenuButton isActive={item.active}>
                              {item.label}
                            </SidebarMenuButton>
                            {item.badge ? <SidebarMenuBadge>{item.badge}</SidebarMenuBadge> : null}
                          </SidebarMenuItem>
                        )}
                      </For>
                    </SidebarMenu>
                  </SidebarGroupContent>
                </SidebarGroup>
              )}
            </For>
          </SidebarContent>
          <SidebarFooter>
            <span style={{ "font-size": "12px", padding: "4px 8px", color: "#71717a" }}>
              Llama 5 8B · 4 runs today
            </span>
          </SidebarFooter>
        </Sidebar>
        <SidebarInset>
          <div style={{ display: "flex", "align-items": "center", gap: "10px", padding: "16px" }}>
            <SidebarTrigger />
            <span style={{ "font-size": "14px", "font-weight": 600 }}>Background tasks</span>
          </div>
          <div style={{ display: "grid", gap: "10px", padding: "0 16px", "font-size": "13px" }}>
            <div style={{ display: "flex", "justify-content": "space-between" }}>
              <span>Billing sync</span>
              <span style={{ color: "#71717a" }}>Rate limit on Stripe · 3m ago</span>
            </div>
            <div style={{ display: "flex", "justify-content": "space-between" }}>
              <span>Ingest pipeline</span>
              <span style={{ color: "#71717a" }}>Waiting on: which queue?</span>
            </div>
            <div style={{ display: "flex", "justify-content": "space-between" }}>
              <span>Usage page</span>
              <span style={{ color: "#71717a" }}>Deployed · watching errors</span>
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
