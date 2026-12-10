import { ChangeDetectionStrategy, Component } from "@angular/core";
import { Toaster, useToast } from "@danzatsu/agent-ui-angular/toast";

@Component({
  selector: "dz-example",
  imports: [Toaster],
  template: `
    <div style="display: grid; gap: 12px; width: 100%; max-width: 520px">
      <div style="display: grid; gap: 4px">
        <span style="font-size: 13px; font-weight: 600">Run notifications</span>
        <span style="font-size: 13px; color: var(--dz-muted, rgba(0, 0, 0, 0.45))">
          Toasts queue in the corner and dismiss themselves.
        </span>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: 8px">
        <button
          type="button"
          style="display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 1px solid var(--dz-border-strong, rgba(0, 0, 0, 0.13)); border-radius: calc(var(--dz-radius, 7px) + 1px); background: var(--dz-surface, #ffffff); color: var(--dz-ink, rgba(0, 0, 0, 0.88)); font-family: var(--dz-font, Inter, sans-serif); font-size: 14px; font-weight: 500; cursor: pointer; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05)"
          (click)="summary()"
        >
          Summary
        </button>
        <button
          type="button"
          style="display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 1px solid var(--dz-border-strong, rgba(0, 0, 0, 0.13)); border-radius: calc(var(--dz-radius, 7px) + 1px); background: var(--dz-surface, #ffffff); color: var(--dz-ink, rgba(0, 0, 0, 0.88)); font-family: var(--dz-font, Inter, sans-serif); font-size: 14px; font-weight: 500; cursor: pointer; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05)"
          (click)="success()"
        >
          Success
        </button>
        <button
          type="button"
          style="display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border: 1px solid var(--dz-border-strong, rgba(0, 0, 0, 0.13)); border-radius: calc(var(--dz-radius, 7px) + 1px); background: var(--dz-surface, #ffffff); color: var(--dz-ink, rgba(0, 0, 0, 0.88)); font-family: var(--dz-font, Inter, sans-serif); font-size: 14px; font-weight: 500; cursor: pointer; box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05)"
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
export default class Example {
  private readonly toast = useToast();
  protected summary() {
    this.toast.toast("Background task finished.");
  }
  protected success() {
    this.toast.toast.success("Invoices 1,001–1,284 synced");
  }
  protected dismissAll() {
    this.toast.dismiss();
  }
}
