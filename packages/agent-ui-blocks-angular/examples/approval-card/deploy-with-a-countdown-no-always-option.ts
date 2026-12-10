import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ApprovalCard } from "@danzatsu/agent-ui-blocks-angular/approval-card";
import type { ApprovalStatus } from "@danzatsu/agent-ui-blocks-angular/approval-card";

interface DeployFact {
  label: string;
  value: string;
}

const FACTS: DeployFact[] = [
  { label: "Commit", value: "4f2c1e9 · main" },
  { label: "Migrations", value: "3 pending" },
  { label: "Rollback", value: "Revert the previous image" },
];

@Component({
  selector: "dz-example",
  imports: [ApprovalCard],
  template: `
    <ng-template #rocket>
      <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M15 6.5c2-2 4-3.5 6-3.5 0 2-1.5 4-3.5 6-1 1-2.9 3.4-4.5 4l-1.5.5-1-1 .5-1.5c.6-1.6 3-3.5 4-4.5Z"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        />
        <path
          d="m13 15-1 5-2-2-3-2-2-3 2-2"
          stroke="currentColor"
          stroke-linecap="round"
          stroke-linejoin="round"
          stroke-width="1.5"
        />
      </svg>
    </ng-template>
    <ng-template #preview
      ><span>{{ note() }}</span></ng-template
    >
    <dz-approval-card
      title="Deploy to production"
      description="main @ 4f2c1e9 · 3 migrations"
      risk="high"
      [icon]="rocket"
      [allowAlways]="false"
      [expiresIn]="90"
      [status]="status()"
      actions="card"
      [details]="facts"
      [onApprove]="approve"
      (onDeny)="deny()"
      (onExpire)="expire()"
      [preview]="preview"
    />
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly facts = FACTS;
  protected readonly status = signal<ApprovalStatus>("pending");
  protected readonly note = signal("The window closes when the countdown ends.");

  protected readonly approve = (): void => {
    this.note.set("Approved – deploying the new image.");
    this.status.set("approved");
  };

  protected deny(): void {
    this.note.set("Declined – the deploy was stopped.");
    this.status.set("denied");
  }

  protected expire(): void {
    this.note.set("Expired – a new deploy request is needed.");
    this.status.set("denied");
  }
}
