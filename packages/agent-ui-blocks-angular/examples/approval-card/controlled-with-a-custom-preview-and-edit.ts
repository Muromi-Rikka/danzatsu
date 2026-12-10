import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { ApprovalCard } from "@danzatsu/agent-ui-blocks-angular/approval-card";
import type {
  ApprovalDetail,
  ApprovalStatus,
} from "@danzatsu/agent-ui-blocks-angular/approval-card";

const FILES = [
  "exports-2023-01.csv",
  "exports-2023-02.csv",
  "exports-2023-03.csv",
  "exports-2023-04.csv",
];

const RETAINED = FILES.slice(0, 2);

@Component({
  selector: "dz-example",
  imports: [ApprovalCard],
  template: `
    <ng-template #preview>
      <div style="display: grid; gap: 4px">
        @for (file of shown(); track file) {
          <span style="display: inline-flex; align-items: center; gap: 6px">
            <svg
              width="13"
              height="13"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.3"
              aria-hidden="true"
            >
              <path d="M4 1.8h5l3 3v10.4H4z" />
              <path d="M9 1.8v3h3" />
            </svg>
            {{ file }}
          </span>
        }
        @if (!edited()) {
          <span style="display: inline-flex; align-items: center; gap: 6px">
            <svg
              width="13"
              height="13"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.3"
              aria-hidden="true"
            >
              <path d="M4 1.8h5l3 3v10.4H4z" />
              <path d="M9 1.8v3h3" />
            </svg>
            +8 more
          </span>
        }
      </div>
    </ng-template>
    <dz-approval-card
      title="Delete 12 files"
      description="Old exports in /reports/2023"
      risk="high"
      [status]="status()"
      actions="card"
      [details]="details()"
      [onApprove]="approve"
      (onDeny)="status.set('denied')"
      (onEdit)="edited.set(true)"
      [preview]="preview"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly status = signal<ApprovalStatus>("pending");
  protected readonly edited = signal(false);
  protected readonly shown = computed(() => (this.edited() ? RETAINED : FILES));
  protected readonly details = computed<ApprovalDetail[]>(() => [
    { label: "Path", value: "/reports/2023" },
    { label: "Files", value: this.edited() ? "2 of 12 kept" : "12 files" },
  ]);
  protected readonly approve = (): void => {
    this.status.set("approved");
  };
}
