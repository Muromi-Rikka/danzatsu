import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { AgentRecap } from "@danzatsu/agent-ui-blocks-angular/agent-recap";
import type { RecapAction, RecapEvent } from "@danzatsu/agent-ui-blocks-angular/agent-recap";

@Component({
  selector: "dz-example",
  imports: [AgentRecap],
  template: `
    <div style="display: grid; gap: 12px">
      <span>{{ line() }}</span>
      <dz-agent-recap
        [events]="events()"
        since="2026-11-24T18:40"
        until="2026-11-25T08:10"
        locale="en-US"
        [onAction]="handle"
        [onUndo]="onUndo"
        [onRedo]="onRedo"
      />
    </div>

    <ng-template #markS>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.2" text-anchor="middle" font-size="8" fill="currentColor">S</text>
      </svg>
    </ng-template>
    <ng-template #markC>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.2" text-anchor="middle" font-size="8" fill="currentColor">C</text>
      </svg>
    </ng-template>
    <ng-template #markG>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.2" text-anchor="middle" font-size="8" fill="currentColor">G</text>
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly markS = viewChild.required<TemplateRef<unknown>>("markS");
  private readonly markC = viewChild.required<TemplateRef<unknown>>("markC");
  private readonly markG = viewChild.required<TemplateRef<unknown>>("markG");

  protected readonly line = signal("Overnight: two approvals, one retry, 38 tickets.");

  protected readonly events = computed<RecapEvent[]>(() => [
    {
      id: "refund",
      kind: "needs",
      at: "2026-11-25T02:14",
      title: "Refund $240 to Acme Corp",
      detail: "Support agent · over the $200 auto-approve limit",
      logo: this.markS(),
      action: "Approve",
      doneLabel: "Approved",
    },
    {
      id: "merge",
      kind: "needs",
      at: "2026-11-25T04:37",
      title: "Merge the checkout fix",
      detail: "All 212 tests green · needs a code owner",
      logo: this.markG(),
      action: "Merge",
      doneLabel: "Merged",
    },
    {
      id: "sync",
      kind: "failed",
      at: "2026-11-25T03:02",
      title: "Contact sync to the CRM",
      detail: "Token expired after 1,284 of 3,900 contacts",
      logo: this.markC(),
    },
    {
      id: "tickets",
      kind: "done",
      at: "2026-11-24T19:05",
      title: "Answered support tickets",
      detail: "first reply in 2 min",
      count: 38,
      logo: this.markS(),
    },
  ]);

  protected readonly handle = async (event: RecapEvent, action: RecapAction): Promise<void> => {
    if (action === "primary" && event.kind === "failed") {
      this.line.set(`Retrying ${event.title}…`);
      const gate = Promise.withResolvers<void>();
      window.setTimeout(gate.resolve, 1500);
      await gate.promise;
      this.line.set(`${event.title} retried from the start.`);
      return;
    }
    this.line.set(action === "review" ? `Reviewing ${event.title}.` : `${event.title} handled.`);
  };

  protected readonly onUndo = (event: RecapEvent): void => {
    this.line.set(`Undid ${event.title}.`);
  };

  protected readonly onRedo = (event: RecapEvent): void => {
    this.line.set(`Redid ${event.title}.`);
  };
}
