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
    <dz-sheet side="left">
      <dz-sheet-trigger>Open navigation</dz-sheet-trigger>
      <dz-sheet-content side="left">
        <dz-sheet-header>
          <dz-sheet-title>Navigation</dz-sheet-title>
          <dz-sheet-description>Jump to a recent project or run.</dz-sheet-description>
        </dz-sheet-header>
        <dz-sheet-footer><dz-sheet-close>Close</dz-sheet-close></dz-sheet-footer>
      </dz-sheet-content>
    </dz-sheet>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
