import { ChangeDetectionStrategy, Component } from "@angular/core";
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
} from "@danzatsu/agent-ui-angular/sidebar";

@Component({
  selector: "dz-example",
  imports: [
    SidebarProvider,
    Sidebar,
    SidebarHeader,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarGroupContent,
    SidebarMenu,
    SidebarMenuItem,
    SidebarMenuButton,
    SidebarMenuBadge,
    SidebarMenuAction,
    SidebarRail,
    SidebarInset,
    SidebarTrigger,
  ],
  template: `
    <div
      style="width: 100%; max-width: 720px; height: 320px; overflow: hidden; border: 1px solid #e5e5e5; border-radius: 10px"
    >
      <dz-sidebar-provider collapsible="icon" side="right">
        <dz-sidebar>
          <dz-sidebar-header>
            <span style="font-size: 13px; font-weight: 600; padding: 4px 8px">Danzatsu</span>
          </dz-sidebar-header>
          <dz-sidebar-content>
            <dz-sidebar-group>
              <dz-sidebar-group-label>Workspace</dz-sidebar-group-label>
              <dz-sidebar-group-content>
                <dz-sidebar-menu>
                  @for (item of items; track item.label; let index = $index) {
                    <dz-sidebar-menu-item>
                      <dz-sidebar-menu-button
                        [isActive]="index === 1"
                        variant="outline"
                        [tooltip]="item.label"
                      >
                        {{ item.label }}
                      </dz-sidebar-menu-button>
                      @if (item.badge) {
                        <dz-sidebar-menu-badge>{{ item.badge }}</dz-sidebar-menu-badge>
                      }
                      <dz-sidebar-menu-action
                        [showOnHover]="true"
                        [ariaLabel]="'More ' + item.label"
                        >⋯</dz-sidebar-menu-action
                      >
                    </dz-sidebar-menu-item>
                  }
                </dz-sidebar-menu>
              </dz-sidebar-group-content>
            </dz-sidebar-group>
          </dz-sidebar-content>
          <dz-sidebar-footer>
            <span style="font-size: 12px; padding: 4px 8px; color: #71717a">2 agents online</span>
          </dz-sidebar-footer>
          <dz-sidebar-rail />
        </dz-sidebar>
        <dz-sidebar-inset>
          <div style="display: flex; align-items: center; gap: 10px; padding: 16px">
            <dz-sidebar-trigger />
            <span style="font-size: 14px; font-weight: 600">Icon-collapsed, right side</span>
          </div>
        </dz-sidebar-inset>
      </dz-sidebar-provider>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly items = [
    { label: "Inbox", badge: "3" },
    { label: "Runs", badge: "12" },
    { label: "Reviews", badge: "" },
  ];
}
