import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@danzatsu/agent-ui-angular/context-menu";

@Component({
  selector: "dz-example",
  imports: [
    ContextMenu,
    ContextMenuTrigger,
    ContextMenuContent,
    ContextMenuLabel,
    ContextMenuItem,
    ContextMenuSeparator,
  ],
  template: `
    <dz-context-menu>
      <dz-context-menu-trigger>
        <div style="border: 1px dashed rgba(0, 0, 0, 0.24); border-radius: 8px; padding: 18px 20px">
          Right-click this area
        </div>
      </dz-context-menu-trigger>
      <dz-context-menu-content>
        <dz-context-menu-label>trace.json</dz-context-menu-label>
        <dz-context-menu-item>Open</dz-context-menu-item>
        <dz-context-menu-item>Copy path</dz-context-menu-item>
        <dz-context-menu-separator></dz-context-menu-separator>
        <dz-context-menu-item>Reveal in folder</dz-context-menu-item>
      </dz-context-menu-content>
    </dz-context-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
