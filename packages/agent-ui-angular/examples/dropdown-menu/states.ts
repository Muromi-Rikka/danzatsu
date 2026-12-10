import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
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
    DropdownMenuCheckboxItem,
    DropdownMenuItem,
    DropdownMenuShortcut,
    DropdownMenuSeparator,
  ],
  template: `
    <dz-dropdown-menu>
      <dz-dropdown-menu-trigger>View options</dz-dropdown-menu-trigger>
      <dz-dropdown-menu-content>
        <dz-dropdown-menu-label [inset]="true">Run list</dz-dropdown-menu-label>
        <dz-dropdown-menu-checkbox-item
          value="hide-done"
          [checked]="hideDone()"
          (onCheckedChange)="hideDone.set($event.checked)"
        >
          Hide completed runs
        </dz-dropdown-menu-checkbox-item>
        <dz-dropdown-menu-separator></dz-dropdown-menu-separator>
        <dz-dropdown-menu-item variant="destructive">
          Delete all runs
          <dz-dropdown-menu-shortcut>⌘⌫</dz-dropdown-menu-shortcut>
        </dz-dropdown-menu-item>
      </dz-dropdown-menu-content>
    </dz-dropdown-menu>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  readonly hideDone = signal(true);
}
