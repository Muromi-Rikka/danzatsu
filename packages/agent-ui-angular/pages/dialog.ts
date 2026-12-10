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
  selector: "dz-page",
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
    <div style="display: grid; gap: 16px; width: 100%; max-width: 460px">
      <div
        style="border: 1px solid rgba(0, 0, 0, 0.12); border-radius: 12px; padding: 20px; display: grid; gap: 14px"
      >
        <div style="display: flex; align-items: center; justify-content: space-between">
          <div>
            <div style="font-size: 15px; font-weight: 600">Acme workspace</div>
            <div style="font-size: 13px; opacity: 0.6">12 members · private</div>
          </div>
          <dz-dialog>
            <dz-dialog-trigger>Edit workspace</dz-dialog-trigger>
            <dz-dialog-content>
              <dz-dialog-header>
                <dz-dialog-title>Edit workspace</dz-dialog-title>
                <dz-dialog-description>
                  The display name is shown in the sidebar, notifications and shared links.
                </dz-dialog-description>
              </dz-dialog-header>
              <div style="display: grid; gap: 10px; padding: 0 24px">
                <div style="display: grid; gap: 4px">
                  <span style="font-size: 13px; font-weight: 500">Display name</span>
                  <span style="font-size: 14px; opacity: 0.65">Acme workspace</span>
                </div>
                <div style="display: grid; gap: 4px">
                  <span style="font-size: 13px; font-weight: 500">Visibility</span>
                  <span style="font-size: 14px; opacity: 0.65">
                    Private — only invited members can open it.
                  </span>
                </div>
              </div>
              <dz-dialog-footer>
                <dz-dialog-close>Cancel</dz-dialog-close>
                <dz-dialog-close>Save changes</dz-dialog-close>
              </dz-dialog-footer>
            </dz-dialog-content>
          </dz-dialog>
        </div>
        <div style="display: grid; gap: 8px">
          <div style="display: flex; justify-content: space-between; font-size: 14px">
            <span>Reviews</span>
            <span style="opacity: 0.6">3 pending</span>
          </div>
          <div style="display: flex; justify-content: space-between; font-size: 14px">
            <span>Runs</span>
            <span style="opacity: 0.6">142 this week</span>
          </div>
        </div>
      </div>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {}
