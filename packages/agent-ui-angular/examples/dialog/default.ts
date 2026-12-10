import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@danzatsu/agent-ui-angular/dialog";

@Component({
  selector: "dz-example",
  imports: [
    Dialog,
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
      <dz-dialog-trigger>Open dialog</dz-dialog-trigger>
      <dz-dialog-content>
        <dz-dialog-header>
          <dz-dialog-title>Edit profile</dz-dialog-title>
          <dz-dialog-description>
            Update the display name and visibility of this workspace.
          </dz-dialog-description>
        </dz-dialog-header>
        <dz-dialog-footer>
          <dz-dialog-close>Cancel</dz-dialog-close>
          <dz-dialog-close>Save changes</dz-dialog-close>
        </dz-dialog-footer>
      </dz-dialog-content>
    </dz-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
