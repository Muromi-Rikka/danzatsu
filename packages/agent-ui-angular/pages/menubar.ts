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
  selector: "dz-page",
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
    <div style="display: grid; gap: 16px; width: 100%; max-width: 460px">
      <div
        style="
          border: 1px solid var(--dz-border, rgba(0, 0, 0, 0.12));
          border-radius: 12px;
          overflow: hidden;
        "
      >
        <dz-menubar>
          <dz-menubar-menu>
            <dz-menubar-trigger>File</dz-menubar-trigger>
            <dz-menubar-content>
              <dz-menubar-item>
                New run
                <dz-menubar-shortcut>⌘N</dz-menubar-shortcut>
              </dz-menubar-item>
              <dz-menubar-item>
                Open…
                <dz-menubar-shortcut>⌘O</dz-menubar-shortcut>
              </dz-menubar-item>
              <dz-menubar-separator />
              <dz-menubar-item>Export trace</dz-menubar-item>
            </dz-menubar-content>
          </dz-menubar-menu>
          <dz-menubar-menu>
            <dz-menubar-trigger>Edit</dz-menubar-trigger>
            <dz-menubar-content>
              <dz-menubar-item>
                Undo
                <dz-menubar-shortcut>⌘Z</dz-menubar-shortcut>
              </dz-menubar-item>
              <dz-menubar-item>
                Redo
                <dz-menubar-shortcut>⇧⌘Z</dz-menubar-shortcut>
              </dz-menubar-item>
            </dz-menubar-content>
          </dz-menubar-menu>
          <dz-menubar-menu>
            <dz-menubar-trigger>View</dz-menubar-trigger>
            <dz-menubar-content>
              <dz-menubar-item>Show sidebar</dz-menubar-item>
              <dz-menubar-item>Show timeline</dz-menubar-item>
            </dz-menubar-content>
          </dz-menubar-menu>
        </dz-menubar>
        <div style="padding: 20px; display: grid; gap: 8px">
          <div style="font-size: 15px; font-weight: 600">Checkout agent</div>
          <div style="font-size: 13px; opacity: 0.6">
            Pick a menu to run a command against the open trace.
          </div>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
