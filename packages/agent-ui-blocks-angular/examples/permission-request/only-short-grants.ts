import { ChangeDetectionStrategy, Component, computed, signal } from "@angular/core";
import { PermissionRequest } from "@danzatsu/agent-ui-blocks-angular/permission-request";
import type {
  PermissionDecision,
  PermissionPreview,
  PermissionScope,
} from "@danzatsu/agent-ui-blocks-angular/permission-request";

const TABLES: PermissionPreview[] = [
  { id: "invoices", label: "invoices", meta: "4,120 rows" },
  { id: "charges", label: "charges", meta: "18,904 rows" },
  { id: "refunds", label: "refunds", meta: "312 rows" },
];

@Component({
  selector: "dz-example",
  imports: [PermissionRequest],
  template: `
    <div style="display: grid; gap: 12px">
      <dz-permission-request
        [agent]="{ name: 'Ops agent', model: 'Gemini 3.8 Flash' }"
        action="read the billing table"
        target="warehouse · read-only"
        risk="safe"
        reason="Reconciling last month's refunds against the invoices table."
        previewTitle="Tables in scope"
        [preview]="tables"
        [scopes]="scopes"
        [duration]="15"
        [decision]="grant()"
        (onDecisionChange)="grant.set($event)"
      />
      <span>{{ status() }}</span>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly tables = TABLES;
  protected readonly scopes: PermissionScope[] = ["once", "timed"];
  protected readonly grant = signal<PermissionDecision | null>(null);

  protected readonly status = computed(() => {
    const current = this.grant();
    if (current === null) return "Waiting for you – no grant yet.";
    if (!current.allow) return "Declined – the agent has to ask again.";
    return current.scope === "timed"
      ? "Granted until the 15-minute window runs out."
      : "Granted once – the next read asks again.";
  });
}
