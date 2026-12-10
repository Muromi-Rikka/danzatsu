import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@danzatsu/agent-ui-angular/sheet";

@Component({
  selector: "dz-example",
  imports: [
    Sheet,
    SheetTrigger,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
    SheetFooter,
    SheetClose,
  ],
  template: `
    <dz-sheet>
      <dz-sheet-trigger>Open settings</dz-sheet-trigger>
      <dz-sheet-content>
        <dz-sheet-header>
          <dz-sheet-title>Workspace settings</dz-sheet-title>
          <dz-sheet-description
            >Choose how this workspace behaves for the team.</dz-sheet-description
          >
        </dz-sheet-header>
        <dz-sheet-footer><dz-sheet-close>Done</dz-sheet-close></dz-sheet-footer>
      </dz-sheet-content>
    </dz-sheet>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
