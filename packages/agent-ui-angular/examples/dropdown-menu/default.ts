import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@danzatsu/agent-ui-angular/dropdown-menu";

@Component({
  selector: "dz-example",
  imports: [
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuGroup,
    DropdownMenuItem,
    DropdownMenuShortcut,
    DropdownMenuSeparator,
  ],
  template: `
    <dz-dropdown-menu>
      <dz-dropdown-menu-trigger>Actions</dz-dropdown-menu-trigger>
      <dz-dropdown-menu-content>
        <dz-dropdown-menu-label>Run 142</dz-dropdown-menu-label>
        <dz-dropdown-menu-group>
          <dz-dropdown-menu-item>
            Rerun
            <dz-dropdown-menu-shortcut>R</dz-dropdown-menu-shortcut>
          </dz-dropdown-menu-item>
          <dz-dropdown-menu-item>Copy run ID</dz-dropdown-menu-item>
          <dz-dropdown-menu-item>Open trace</dz-dropdown-menu-item>
        </dz-dropdown-menu-group>
        <dz-dropdown-menu-separator></dz-dropdown-menu-separator>
        <dz-dropdown-menu-item>Archive</dz-dropdown-menu-item>
      </dz-dropdown-menu-content>
    </dz-dropdown-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
