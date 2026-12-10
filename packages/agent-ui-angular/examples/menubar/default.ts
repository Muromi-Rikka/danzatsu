import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Menubar,
  MenubarContent,
  MenubarItem,
  MenubarMenu,
  MenubarSeparator,
  MenubarShortcut,
  MenubarTrigger,
} from "@danzatsu/agent-ui-angular/menubar";

@Component({
  selector: "dz-example",
  imports: [
    Menubar,
    MenubarMenu,
    MenubarTrigger,
    MenubarContent,
    MenubarItem,
    MenubarSeparator,
    MenubarShortcut,
  ],
  template: `
    <dz-menubar>
      <dz-menubar-menu>
        <dz-menubar-trigger>File</dz-menubar-trigger>
        <dz-menubar-content>
          <dz-menubar-item>
            New run
            <dz-menubar-shortcut>⌘N</dz-menubar-shortcut>
          </dz-menubar-item>
          <dz-menubar-item>Open…</dz-menubar-item>
          <dz-menubar-separator />
          <dz-menubar-item>Export trace</dz-menubar-item>
        </dz-menubar-content>
      </dz-menubar-menu>
      <dz-menubar-menu>
        <dz-menubar-trigger>Edit</dz-menubar-trigger>
        <dz-menubar-content>
          <dz-menubar-item>Undo</dz-menubar-item>
          <dz-menubar-item>Redo</dz-menubar-item>
        </dz-menubar-content>
      </dz-menubar-menu>
    </dz-menubar>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
