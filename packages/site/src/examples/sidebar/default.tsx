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
} from "@danzatsu/agent-ui/sidebar";

const items = ["Inbox", "Runs", "Reviews"];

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
      <SidebarProvider>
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
                    <SidebarMenuItem key={item}>
                      <SidebarMenuButton isActive={index === 0}>{item}</SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
        <SidebarInset>
          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: 16 }}>
            <SidebarTrigger />
            <span style={{ fontSize: 14, fontWeight: 600 }}>Background tasks</span>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
