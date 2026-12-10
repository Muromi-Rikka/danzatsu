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
  selector: "dz-page",
  imports: [
    ContextMenu,
    ContextMenuTrigger,
    ContextMenuContent,
    ContextMenuLabel,
    ContextMenuItem,
    ContextMenuSeparator,
  ],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 460px">
      <div style="font-size: 15px; font-weight: 600">Canvas files</div>
      <div style="display: grid; gap: 10px">
        <dz-context-menu>
          <dz-context-menu-trigger>
            <div
              style="border: 1px solid rgba(0, 0, 0, 0.12); border-radius: 10px; padding: 12px 14px; display: flex; justify-content: space-between"
            >
              <span style="font-size: 14px">trace.json</span>
              <span style="font-size: 13px; opacity: 0.6">18 KB</span>
            </div>
          </dz-context-menu-trigger>
          <dz-context-menu-content>
            <dz-context-menu-label>trace.json</dz-context-menu-label>
            <dz-context-menu-item>Open</dz-context-menu-item>
            <dz-context-menu-item>Copy path</dz-context-menu-item>
            <dz-context-menu-item>Duplicate</dz-context-menu-item>
            <dz-context-menu-separator></dz-context-menu-separator>
            <dz-context-menu-item variant="destructive">Delete file</dz-context-menu-item>
          </dz-context-menu-content>
        </dz-context-menu>
        <div
          style="border: 1px dashed rgba(0, 0, 0, 0.2); border-radius: 10px; padding: 18px 14px; font-size: 13px; opacity: 0.6"
        >
          Right-click a file for its actions.
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
