import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Toaster, useToast } from "@danzatsu/agent-ui-angular/toast";

@Component({
  selector: "dz-example",
  imports: [Toaster],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 520px">
      <div style="display: grid; gap: 4px">
        <span style="font-size: 13px; font-weight: 600">Alert severity</span>
        <span style="font-size: 13px; color: var(--dz-muted, rgba(0, 0, 0, 0.45))">
          Error, info and warning toasts share one region.
        </span>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 8px">
        <button
          type="button"
          style="display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 1px solid var(--dz-border-strong, rgba(0, 0, 0, 0.13)); border-radius: calc(var(--dz-radius, 7px) + 1px); background: var(--dz-surface, #ffffff); color: var(--dz-ink, rgba(0, 0, 0, 0.88)); font-family: var(--dz-font, Inter, sans-serif); font-size: 14px; font-weight: 500; cursor: pointer; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05)"
          (click)="error()"
        >
          Error
        </button>
        <button
          type="button"
          style="display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 1px solid var(--dz-border-strong, rgba(0, 0, 0, 0.13)); border-radius: calc(var(--dz-radius, 7px) + 1px); background: var(--dz-surface, #ffffff); color: var(--dz-ink, rgba(0, 0, 0, 0.88)); font-family: var(--dz-font, Inter, sans-serif); font-size: 14px; font-weight: 500; cursor: pointer; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05)"
          (click)="info()"
        >
          Info
        </button>
        <button
          type="button"
          style="display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 1px solid var(--dz-border-strong, rgba(0, 0, 0, 0.13)); border-radius: calc(var(--dz-radius, 7px) + 1px); background: var(--dz-surface, #ffffff); color: var(--dz-ink, rgba(0, 0, 0, 0.88)); font-family: var(--dz-font, Inter, sans-serif); font-size: 14px; font-weight: 500; cursor: pointer; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05)"
          (click)="warning()"
        >
          Warning
        </button>
      </div>
      <dz-toaster side="top" align="center" />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly toast = useToast();
  protected error() {
    this.toast.toast.error("Billing sync stopped: 429 from Stripe");
  }
  protected info() {
    this.toast.toast.info("Approval requested from Dana");
  }
  protected warning() {
    this.toast.toast.warning("Rate limit reached; retrying in 30s");
  }
}
