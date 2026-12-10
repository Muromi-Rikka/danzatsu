import { For } from "solid-js";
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
} from "@danzatsu/agent-ui-solid/sidebar";

const items = ["Inbox", "Runs", "Reviews"];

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
      <SidebarProvider>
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
                        <SidebarMenuButton isActive={index() === 0}>{item}</SidebarMenuButton>
                      </SidebarMenuItem>
                    )}
                  </For>
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          </SidebarContent>
        </Sidebar>
        <SidebarInset>
          <div style={{ display: "flex", "align-items": "center", gap: "10px", padding: "16px" }}>
            <SidebarTrigger />
            <span style={{ "font-size": "14px", "font-weight": 600 }}>Background tasks</span>
          </div>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}
