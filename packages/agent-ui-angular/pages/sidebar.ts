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
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@danzatsu/agent-ui-angular/sidebar";

@Component({
  selector: "dz-page",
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
    SidebarInset,
    SidebarTrigger,
  ],
  template: `
    <div
      style="width: 100%; max-width: 820px; height: 420px; overflow: hidden; border: 1px solid #e5e5e5; border-radius: 10px"
    >
      <dz-sidebar-provider>
        <dz-sidebar>
          <dz-sidebar-header>
            <span style="font-size: 14px; font-weight: 600; padding: 4px 8px">Danzatsu</span>
          </dz-sidebar-header>
          <dz-sidebar-content>
            @for (group of groups; track group.label) {
              <dz-sidebar-group>
                <dz-sidebar-group-label>{{ group.label }}</dz-sidebar-group-label>
                <dz-sidebar-group-content>
                  <dz-sidebar-menu>
                    @for (item of group.items; track item.label) {
                      <dz-sidebar-menu-item>
                        <dz-sidebar-menu-button [isActive]="item.active">{{
                          item.label
                        }}</dz-sidebar-menu-button>
                        @if (item.badge) {
                          <dz-sidebar-menu-badge>{{ item.badge }}</dz-sidebar-menu-badge>
                        }
                      </dz-sidebar-menu-item>
                    }
                  </dz-sidebar-menu>
                </dz-sidebar-group-content>
              </dz-sidebar-group>
            }
          </dz-sidebar-content>
          <dz-sidebar-footer>
            <span style="font-size: 12px; padding: 4px 8px; color: #71717a"
              >Llama 5 8B · 4 runs today</span
            >
          </dz-sidebar-footer>
        </dz-sidebar>
        <dz-sidebar-inset>
          <div style="display: flex; align-items: center; gap: 10px; padding: 16px">
            <dz-sidebar-trigger />
            <span style="font-size: 14px; font-weight: 600">Background tasks</span>
          </div>
          <div style="display: grid; gap: 10px; padding: 0 16px; font-size: 13px">
            <div style="display: flex; justify-content: space-between">
              <span>Billing sync</span
              ><span style="color: #71717a">Rate limit on Stripe · 3m ago</span>
            </div>
            <div style="display: flex; justify-content: space-between">
              <span>Ingest pipeline</span
              ><span style="color: #71717a">Waiting on: which queue?</span>
            </div>
            <div style="display: flex; justify-content: space-between">
              <span>Usage page</span><span style="color: #71717a">Deployed · watching errors</span>
            </div>
          </div>
        </dz-sidebar-inset>
      </dz-sidebar-provider>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly groups = [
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
}
