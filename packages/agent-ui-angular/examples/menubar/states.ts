import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import {
  Menubar,
  MenubarCheckboxItem,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarTrigger,
} from "@danzatsu/agent-ui-angular/menubar";

@Component({
  selector: "dz-example",
  imports: [
    Menubar,
    MenubarMenu,
    MenubarTrigger,
    MenubarContent,
    MenubarCheckboxItem,
    MenubarItem,
    MenubarSeparator,
  ],
  template: `
    <dz-menubar>
      <dz-menubar-menu>
        <dz-menubar-trigger>View</dz-menubar-trigger>
        <dz-menubar-content>
          <dz-menubar-checkbox-item
            value="sidebar"
            [checked]="showSidebar()"
            (onCheckedChange)="showSidebar.set($event)"
          >
            Show sidebar
          </dz-menubar-checkbox-item>
          <dz-menubar-separator />
          <dz-menubar-item variant="destructive">Reset layout</dz-menubar-item>
        </dz-menubar-content>
      </dz-menubar-menu>
    </dz-menubar>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly showSidebar = signal(true);
}
