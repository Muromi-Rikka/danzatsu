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
  selector: "dz-page",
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
    <div style="display: grid; gap: 16px; width: 100%; max-width: 460px">
      <div
        style="border: 1px solid rgba(0, 0, 0, 0.12); border-radius: 12px; padding: 20px; display: grid; gap: 14px"
      >
        <div style="display: flex; align-items: center; justify-content: space-between">
          <div>
            <div style="font-size: 15px; font-weight: 600">Release 2.8</div>
            <div style="font-size: 13px; opacity: 0.6">12 checks passed · 0 blocking</div>
          </div>
          <dz-alert-dialog>
            <dz-alert-dialog-trigger>Publish release</dz-alert-dialog-trigger>
            <dz-alert-dialog-content>
              <dz-alert-dialog-header>
                <dz-alert-dialog-title>Publish release 2.8?</dz-alert-dialog-title>
                <dz-alert-dialog-description>
                  Every workspace receives the update as soon as it is published.
                </dz-alert-dialog-description>
              </dz-alert-dialog-header>
              <dz-alert-dialog-footer>
                <dz-alert-dialog-cancel>Cancel</dz-alert-dialog-cancel>
                <dz-alert-dialog-action>Publish</dz-alert-dialog-action>
              </dz-alert-dialog-footer>
            </dz-alert-dialog-content>
          </dz-alert-dialog>
        </div>
        <div style="display: grid; gap: 8px">
          <div style="display: flex; justify-content: space-between; font-size: 14px">
            <span>Changes</span>
            <span style="opacity: 0.6">6 components</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 14px">
            <span>Reviewers</span>
            <span style="opacity: 0.6">Mira, Sam</span>
          </div>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
