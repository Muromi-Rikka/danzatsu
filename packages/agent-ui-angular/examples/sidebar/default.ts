import { ChangeDetectionStrategy, Component } from "@angular/core";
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
} from "@danzatsu/agent-ui-angular/sidebar";

@Component({
  selector: "dz-example",
  imports: [
    SidebarProvider,
    Sidebar,
    SidebarHeader,
    SidebarContent,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarGroupContent,
    SidebarMenu,
    SidebarMenuItem,
    SidebarMenuButton,
    SidebarInset,
    SidebarTrigger,
  ],
  template: `
    <div
      style="width: 100%; max-width: 720px; height: 320px; overflow: hidden; border: 1px solid #e5e5e5; border-radius: 10px"
    >
      <dz-sidebar-provider>
        <dz-sidebar>
          <dz-sidebar-header
            ><span style="font-size: 13px; font-weight: 600; padding: 4px 8px"
              >Danzatsu</span
            ></dz-sidebar-header
          >
          <dz-sidebar-content>
            <dz-sidebar-group>
              <dz-sidebar-group-label>Workspace</dz-sidebar-group-label>
              <dz-sidebar-group-content>
                <dz-sidebar-menu>
                  @for (item of items; track item; let index = $index) {
                    <dz-sidebar-menu-item
                      ><dz-sidebar-menu-button [isActive]="index === 0">{{
                        item
                      }}</dz-sidebar-menu-button></dz-sidebar-menu-item
                    >
                  }
                </dz-sidebar-menu>
              </dz-sidebar-group-content>
            </dz-sidebar-group>
          </dz-sidebar-content>
        </dz-sidebar>
        <dz-sidebar-inset>
          <div style="display: flex; align-items: center; gap: 10px; padding: 16px">
            <dz-sidebar-trigger /><span style="font-size: 14px; font-weight: 600"
              >Background tasks</span
            >
          </div>
        </dz-sidebar-inset>
      </dz-sidebar-provider>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly items = ["Inbox", "Runs", "Reviews"];
}
