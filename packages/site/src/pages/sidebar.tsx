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
} from "@danzatsu/agent-ui/sidebar";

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
        maxWidth: 820,
        height: 420,
        overflow: "hidden",
        border: "1px solid var(--dz-border, #e5e5e5)",
        borderRadius: 10,
      }}
    >
      <SidebarProvider>
        <Sidebar>
          <SidebarHeader>
            <span style={{ fontSize: 14, fontWeight: 600, padding: "4px 8px" }}>Danzatsu</span>
          </SidebarHeader>
          <SidebarContent>
            {groups.map((group) => (
              <SidebarGroup key={group.label}>
                <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {group.items.map((item) => (
                      <SidebarMenuItem key={item.label}>
                        <SidebarMenuButton isActive={item.active}>{item.label}</SidebarMenuButton>
                        {item.badge ? <SidebarMenuBadge>{item.badge}</SidebarMenuBadge> : null}
                      </SidebarMenuItem>
                    ))}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </SidebarContent>
          <SidebarFooter>
            <span style={{ fontSize: 12, padding: "4px 8px", color: "var(--dz-muted, #71717a)" }}>
              Llama 5 8B · 4 runs today
            </span>
          </SidebarFooter>
        </Sidebar>
        <SidebarInset>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 16 }}>
            <SidebarTrigger />
            <span style={{ fontSize: 14, fontWeight: 600 }}>Background tasks</span>
          </div>
          <div style={{ display: "grid", gap: 10, padding: "0 16px", fontSize: 13 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Billing sync</span>
              <span style={{ color: "var(--dz-muted, #71717a)" }}>
                Rate limit on Stripe · 3m ago
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Ingest pipeline</span>
              <span style={{ color: "var(--dz-muted, #71717a)" }}>Waiting on: which queue?</span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <span>Usage page</span>
              <span style={{ color: "var(--dz-muted, #71717a)" }}>Deployed · watching errors</span>
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
