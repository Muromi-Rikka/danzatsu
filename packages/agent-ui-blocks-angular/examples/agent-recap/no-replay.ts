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
    <dz-agent-recap
      [events]="events()"
      since="2026-11-24T18:40"
      until="2026-11-25T08:10"
      locale="en-US"
      [replay]="0"
    />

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
    <ng-template #markL>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
        <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" stroke-width="1.4" />
        <text x="9" y="12.2" text-anchor="middle" font-size="8" fill="currentColor">L</text>
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly markS = viewChild.required<TemplateRef<unknown>>("markS");
  private readonly markC = viewChild.required<TemplateRef<unknown>>("markC");
  private readonly markG = viewChild.required<TemplateRef<unknown>>("markG");
  private readonly markL = viewChild.required<TemplateRef<unknown>>("markL");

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
    {
      id: "stale",
      kind: "done",
      at: "2026-11-24T20:10",
      title: "Closed stale pull requests",
      count: 6,
      logo: this.markG(),
    },
    {
      id: "triage",
      kind: "done",
      at: "2026-11-24T22:30",
      title: "Triaged new issues",
      detail: "4 marked urgent",
      count: 17,
      logo: this.markL(),
    },
  ]);
}
