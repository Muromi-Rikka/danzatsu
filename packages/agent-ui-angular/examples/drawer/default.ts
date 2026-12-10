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
  selector: "dz-example",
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
    <dz-drawer>
      <dz-drawer-trigger>Open drawer</dz-drawer-trigger>
      <dz-drawer-content>
        <dz-drawer-header>
          <dz-drawer-title>Recent runs</dz-drawer-title>
          <dz-drawer-description
            >Swipe or drag the sheet to browse earlier runs.</dz-drawer-description
          >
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
