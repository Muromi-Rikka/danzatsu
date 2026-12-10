import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@danzatsu/agent-ui-angular/sheet";

@Component({
  selector: "dz-page",
  imports: [
    Sheet,
    SheetTrigger,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
    SheetFooter,
    SheetClose,
  ],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 460px">
      <div
        style="border: 1px solid rgba(0,0,0,0.12); border-radius: 12px; padding: 20px; display: grid; gap: 14px"
      >
        <div style="display: flex; align-items: center; justify-content: space-between">
          <div>
            <div style="font-size: 15px; font-weight: 600">Workspace settings</div>
            <div style="font-size: 13px; opacity: 0.6">Notifications, members and billing</div>
          </div>
          <dz-sheet>
            <dz-sheet-trigger>Open settings</dz-sheet-trigger>
            <dz-sheet-content>
              <dz-sheet-header>
                <dz-sheet-title>Workspace settings</dz-sheet-title>
                <dz-sheet-description
                  >Review the options that affect the whole team.</dz-sheet-description
                >
              </dz-sheet-header>
              <div style="display: grid; gap: 12px; padding: 0 24px; font-size: 14px">
                <div style="display: flex; justify-content: space-between">
                  <span>Run notifications</span><span style="opacity: 0.6">Mentions only</span>
                </div>
                <div style="display: flex; justify-content: space-between">
                  <span>Retention</span><span style="opacity: 0.6">90 days</span>
                </div>
                <div style="display: flex; justify-content: space-between">
                  <span>Plan</span><span style="opacity: 0.6">Team</span>
                </div>
              </div>
              <dz-sheet-footer><dz-sheet-close>Done</dz-sheet-close></dz-sheet-footer>
            </dz-sheet-content>
          </dz-sheet>
        </div>
        <div style="font-size: 14px; opacity: 0.6">
          Changes apply to every member of Acme workspace.
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
