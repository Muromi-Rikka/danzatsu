import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
} from "@danzatsu/agent-ui-angular/dialog";

@Component({
  selector: "dz-example",
  imports: [
    Dialog,
    DialogPortal,
    DialogTrigger,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
    DialogFooter,
    DialogClose,
  ],
  template: `
    <dz-dialog>
      <dz-dialog-portal [inline]="true">
        <dz-dialog-trigger>Open inline dialog</dz-dialog-trigger>
        <dz-dialog-content>
          <dz-dialog-header>
            <dz-dialog-title>Archive project</dz-dialog-title>
            <dz-dialog-description>
              Move this project out of the active list. You can restore it later.
            </dz-dialog-description>
          </dz-dialog-header>
          <dz-dialog-footer>
            <dz-dialog-close>Keep it</dz-dialog-close>
            <dz-dialog-close>Archive</dz-dialog-close>
          </dz-dialog-footer>
        </dz-dialog-content>
      </dz-dialog-portal>
    </dz-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
