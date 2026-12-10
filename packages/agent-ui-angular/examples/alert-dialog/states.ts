import { ChangeDetectionStrategy, Component } from "@angular/core";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@danzatsu/agent-ui-angular/alert-dialog";

@Component({
  selector: "dz-example",
  imports: [
    AlertDialog,
    AlertDialogTrigger,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogCancel,
    AlertDialogAction,
  ],
  template: `
    <dz-alert-dialog>
      <dz-alert-dialog-trigger>Delete workspace</dz-alert-dialog-trigger>
      <dz-alert-dialog-content size="sm">
        <dz-alert-dialog-header>
          <dz-alert-dialog-title>Delete this workspace?</dz-alert-dialog-title>
          <dz-alert-dialog-description>
            All projects, runs and history are removed. This cannot be undone.
          </dz-alert-dialog-description>
        </dz-alert-dialog-header>
        <dz-alert-dialog-footer>
          <dz-alert-dialog-cancel>Cancel</dz-alert-dialog-cancel>
          <dz-alert-dialog-action variant="destructive">Delete</dz-alert-dialog-action>
        </dz-alert-dialog-footer>
      </dz-alert-dialog-content>
    </dz-alert-dialog>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {}
