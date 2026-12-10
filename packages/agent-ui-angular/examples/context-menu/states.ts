import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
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
    ContextMenuCheckboxItem,
    ContextMenuItem,
    ContextMenuSeparator,
  ],
  template: `
    <dz-context-menu>
      <dz-context-menu-trigger>
        <div style="border: 1px dashed rgba(0, 0, 0, 0.24); border-radius: 8px; padding: 18px 20px">
          Right-click for canvas options
        </div>
      </dz-context-menu-trigger>
      <dz-context-menu-content>
        <dz-context-menu-label [inset]="true">Canvas</dz-context-menu-label>
        <dz-context-menu-checkbox-item
          value="grid"
          [checked]="showGrid()"
          (onCheckedChange)="showGrid.set($event.checked)"
        >
          Show grid
        </dz-context-menu-checkbox-item>
        <dz-context-menu-separator></dz-context-menu-separator>
        <dz-context-menu-item variant="destructive">Clear canvas</dz-context-menu-item>
      </dz-context-menu-content>
    </dz-context-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly showGrid = signal(false);
}
