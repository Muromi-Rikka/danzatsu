import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@danzatsu/agent-ui-angular/drawer";

@Component({
  selector: "dz-page",
  imports: [
    Drawer,
    DrawerTrigger,
    DrawerContent,
    DrawerHeader,
    DrawerTitle,
    DrawerDescription,
    DrawerFooter,
    DrawerClose,
  ],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 460px">
      <div
        style="border: 1px solid rgba(0, 0, 0, 0.12); border-radius: 12px; padding: 20px; display: grid; gap: 14px"
      >
        <div style="font-size: 15px; font-weight: 600">Recent runs</div>
        <div style="display: grid; gap: 10px">
          <div style="display: flex; justify-content: space-between; font-size: 14px">
            <span>#142 · checkout agent</span>
            <span style="opacity: 0.6">running</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 14px">
            <span>#141 · docs agent</span>
            <span style="opacity: 0.6">passed</span>
          </div>
        </div>
        <dz-drawer>
          <dz-drawer-trigger>Browse all runs</dz-drawer-trigger>
          <dz-drawer-content>
            <dz-drawer-header>
              <dz-drawer-title>All runs</dz-drawer-title>
              <dz-drawer-description>Drag the sheet up for older activity.</dz-drawer-description>
            </dz-drawer-header>
            <div style="display: grid; gap: 10px; padding: 0 24px; font-size: 14px">
              <span>#140 · release checks</span>
              <span>#139 · docs agent</span>
              <span>#138 · checkout agent</span>
            </div>
            <dz-drawer-footer>
              <dz-drawer-close>Close</dz-drawer-close>
            </dz-drawer-footer>
          </dz-drawer-content>
        </dz-drawer>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
