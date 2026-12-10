import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHandle,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@danzatsu/agent-ui-angular/drawer";

@Component({
  selector: "dz-example",
  imports: [
    Drawer,
    DrawerTrigger,
    DrawerContent,
    DrawerHandle,
    DrawerHeader,
    DrawerTitle,
    DrawerDescription,
    DrawerFooter,
    DrawerClose,
  ],
  template: `
    <dz-drawer side="left">
      <dz-drawer-trigger>Open run details</dz-drawer-trigger>
      <dz-drawer-content side="left">
        <dz-drawer-handle ariaLabel="Resize drawer">Resize</dz-drawer-handle>
        <dz-drawer-header>
          <dz-drawer-title>Run details</dz-drawer-title>
          <dz-drawer-description>Drag the handle to widen this panel.</dz-drawer-description>
        </dz-drawer-header>
        <dz-drawer-footer>
          <dz-drawer-close>Close</dz-drawer-close>
        </dz-drawer-footer>
      </dz-drawer-content>
    </dz-drawer>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
