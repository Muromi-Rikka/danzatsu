import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-angular/dropdown-menu";

@Component({
  selector: "dz-page",
  imports: [
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuItem,
    DropdownMenuShortcut,
    DropdownMenuSeparator,
  ],
  template: `
    <div style="display: grid; gap: 16px; width: 100%; max-width: 460px">
      <div
        style="border: 1px solid rgba(0, 0, 0, 0.12); border-radius: 12px; padding: 20px; display: grid; gap: 12px"
      >
        <div style="display: flex; align-items: center; justify-content: space-between">
          <div>
            <div style="font-size: 15px; font-weight: 600">Runs</div>
            <div style="font-size: 13px; opacity: 0.6">142 total · 3 waiting</div>
          </div>
          <dz-dropdown-menu>
            <dz-dropdown-menu-trigger>Actions</dz-dropdown-menu-trigger>
            <dz-dropdown-menu-content>
              <dz-dropdown-menu-label>Run 142</dz-dropdown-menu-label>
              <dz-dropdown-menu-item>
                Rerun
                <dz-dropdown-menu-shortcut>R</dz-dropdown-menu-shortcut>
              </dz-dropdown-menu-item>
              <dz-dropdown-menu-item>Copy run ID</dz-dropdown-menu-item>
              <dz-dropdown-menu-item>Open trace</dz-dropdown-menu-item>
              <dz-dropdown-menu-separator></dz-dropdown-menu-separator>
              <dz-dropdown-menu-item variant="destructive">Delete run</dz-dropdown-menu-item>
            </dz-dropdown-menu-content>
          </dz-dropdown-menu>
        </div>
        <div style="display: grid; gap: 8px; font-size: 14px">
          <span>#142 · checkout agent · running</span>
          <span>#141 · docs agent · passed</span>
          <span>#140 · release checks · passed</span>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
