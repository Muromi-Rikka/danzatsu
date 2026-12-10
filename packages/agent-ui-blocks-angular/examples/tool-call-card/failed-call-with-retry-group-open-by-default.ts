import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import type { OnDestroy } from "@angular/core";
import { ToolCallCard, ToolCallGroup } from "@danzatsu/agent-ui-blocks-angular/tool-call-card";
import type { ToolCallStatus } from "@danzatsu/agent-ui-blocks-angular/tool-call-card";

const HITS = {
  hits: [
    { title: "Refund policy", section: "Payments", score: 0.92 },
    { title: "Double charges", section: "Billing", score: 0.87 },
    { title: "Refund timelines", section: "Payments", score: 0.81 },
  ],
  took_ms: 380,
};

@Component({
  selector: "dz-example",
  imports: [ToolCallCard, ToolCallGroup],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 520px">
      <dz-tool-call-group [defaultOpen]="true" label="Checked the knowledge base">
        <dz-tool-call-card
          name="kb.search"
          status="success"
          [args]="searchArgs"
          [result]="hits"
          [duration]="380"
        />
        <dz-tool-call-card
          name="kb.fetch"
          [status]="fetchStatus()"
          [args]="fetchArgs"
          [result]="fetchStatus() === 'success' ? fetched : undefined"
          [error]="
            fetchStatus() === 'error' ? '403 – the agent has no access to this space' : undefined
          "
          [duration]="fetchStatus() === 'success' ? 940 : undefined"
          (onRetry)="retry()"
        />
      </dz-tool-call-group>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example implements OnDestroy {
  protected readonly searchArgs = { q: "refund policy" };
  protected readonly fetchArgs = { id: "doc_381" };
  protected readonly hits = HITS;
  protected readonly fetched = { id: "doc_381", title: "Refunds and double charges", words: 1840 };
  protected readonly fetchStatus = signal<ToolCallStatus>("error");
  private timer: number | undefined;

  protected retry(): void {
    this.fetchStatus.set("running");
    this.timer = window.setTimeout(() => this.fetchStatus.set("success"), 900);
  }

  ngOnDestroy(): void {
    window.clearTimeout(this.timer);
  }
}
