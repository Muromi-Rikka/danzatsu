import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { PermissionRequest } from "@danzatsu/agent-ui-blocks-angular/permission-request";
import type {
  PermissionDecision,
  PermissionPreview,
} from "@danzatsu/agent-ui-blocks-angular/permission-request";

const NOW = Date.now();

@Component({
  selector: "dz-example",
  imports: [PermissionRequest],
  template: `
    <div style="display: grid; gap: 12px">
      <dz-permission-request
        [agent]="{ name: 'Sales agent', model: 'DeepSeek V4' }"
        action="send 40 emails"
        target="Gmail · to customers"
        risk="risky"
        reason="Follow-ups for everyone who started a trial last week and hasn't logged in since."
        previewTitle="Recipients"
        [preview]="preview()"
        [decision]="grant()"
        (onDecisionChange)="changed($event)"
      />
      <div style="display: grid; gap: 6px">
        <span>
          Run-time check:
          {{ allowed() ? "allowed to send" : "no live grant – the agent must ask again" }}
        </span>
        <button type="button" (click)="run()">Run “send 40 emails”</button>
        @if (runText()) {
          <span>{{ runText() }}</span>
        }
      </div>
    </div>

    <ng-template #mailGlyph>
      <svg
        width="14"
        height="14"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        stroke-width="1.3"
        aria-hidden="true"
      >
        <rect x="1.8" y="3.2" width="12.4" height="9.6" rx="1.4"></rect>
        <path d="m2.4 4 5.6 4.6L13.6 4"></path>
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly mailGlyph = viewChild<TemplateRef<unknown>>("mailGlyph");

  protected readonly grant = signal<PermissionDecision | null>(null);
  protected readonly runText = signal<string | null>(null);

  protected readonly preview = computed<PermissionPreview[]>(() => {
    const icon = this.mailGlyph();
    return [
      { id: "a", label: "anna.berg@northwind.com", meta: "Trial ends Fri", icon },
      { id: "b", label: "j.chen@lumen.io", meta: "Trial ends Sat", icon },
      { id: "c", label: "maria@acme-retail.co", meta: "Trial ends Sat", icon },
    ];
  });

  protected readonly allowed = computed(() => {
    const current = this.grant();
    return current?.allow === true && (current.scope !== "timed" || (current.until ?? 0) > NOW);
  });

  protected changed(next: PermissionDecision | null): void {
    this.runText.set(null);
    this.grant.set(next);
  }

  protected run(): void {
    this.runText.set(this.allowed() ? "Ran – sent 40 emails." : "Stopped – asked you first.");
  }
}
