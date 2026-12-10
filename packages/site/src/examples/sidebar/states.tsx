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
} from "@danzatsu/agent-ui/sidebar";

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
        maxWidth: 720,
        height: 320,
        overflow: "hidden",
        border: "1px solid #e5e5e5",
        borderRadius: 10,
      }}
    >
      <SidebarProvider collapsible="icon" side="right">
        <Sidebar>
          <SidebarHeader>
            <span style={{ fontSize: 13, fontWeight: 600, padding: "4px 8px" }}>Danzatsu</span>
          </SidebarHeader>
          <SidebarContent>
            <SidebarGroup>
              <SidebarGroupLabel>Workspace</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {items.map((item, index) => (
                    <SidebarMenuItem key={item.label}>
                      <SidebarMenuButton
                        isActive={index === 1}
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
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
          <SidebarFooter>
            <span style={{ fontSize: 12, padding: "4px 8px", color: "#71717a" }}>
              2 agents online
            </span>
          </SidebarFooter>
          <SidebarRail />
        </Sidebar>
        <SidebarInset>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 16 }}>
            <SidebarTrigger />
            <span style={{ fontSize: 14, fontWeight: 600 }}>Icon-collapsed, right side</span>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
