import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Toaster, useToast } from "@danzatsu/agent-ui-angular/toast";

@Component({
  selector: "dz-page",
  imports: [Toaster],
  template: `
    <div style="width: 100%; max-width: 520px; display: grid; gap: 14px">
      <div>
        <span style="font-size: 14px; font-weight: 600">Notifications</span>
        <p style="margin: 6px 0 0; font-size: 13px; color: #71717a">
          Toasts stack in the corner, pause on hover, and close on Escape or a swipe.
        </p>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 8px">
        <button
          type="button"
          style="padding: 8px 14px; border: 1px solid #e5e5e5; border-radius: 8px; background: #fff; font-size: 13px; cursor: pointer"
          (click)="summary()"
        >
          Summary
        </button>
        <button
          type="button"
          style="padding: 8px 14px; border: 1px solid #e5e5e5; border-radius: 8px; background: #fff; font-size: 13px; cursor: pointer"
          (click)="success()"
        >
          Success
        </button>
        <button
          type="button"
          style="padding: 8px 14px; border: 1px solid #e5e5e5; border-radius: 8px; background: #fff; font-size: 13px; cursor: pointer"
          (click)="error()"
        >
          Error
        </button>
        <button
          type="button"
          style="padding: 8px 14px; border: 1px solid #e5e5e5; border-radius: 8px; background: #fff; font-size: 13px; cursor: pointer"
          (click)="warning()"
        >
          Warning
        </button>
        <button
          type="button"
          style="padding: 8px 14px; border: 1px solid #e5e5e5; border-radius: 8px; background: #fff; font-size: 13px; cursor: pointer"
          (click)="dismissAll()"
        >
          Dismiss all
        </button>
      </div>
      <dz-toaster />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly toast = useToast();
  protected summary() {
    this.toast.toast("Background task finished.");
  }
  protected success() {
    this.toast.toast.success("Invoices 1,001–1,284 synced");
  }
  protected error() {
    this.toast.toast.error("Billing sync stopped: 429 from Stripe");
  }
  protected warning() {
    this.toast.toast.warning("Rate limit reached; retrying in 30s");
  }
  protected dismissAll() {
    this.toast.dismiss();
  }
}
