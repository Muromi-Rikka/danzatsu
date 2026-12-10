import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { ToolCallCard } from "@danzatsu/agent-ui-blocks-angular/tool-call-card";

const ARGS = { query: "CRM pricing 2026", max_results: 5 };

const RESULT = {
  results: [
    {
      title: "HubSpot Sales Hub pricing",
      url: "https://www.hubspot.com/pricing/sales",
      price_per_seat: 90,
    },
    {
      title: "Pipedrive plans and pricing",
      url: "https://www.pipedrive.com/en/pricing",
      price_per_seat: 49,
    },
    { title: "Attio pricing", url: "https://attio.com/pricing", price_per_seat: 59 },
    { title: "Close CRM pricing", url: "https://www.close.com/pricing", price_per_seat: 49 },
    {
      title: "Salesforce Starter Suite",
      url: "https://www.salesforce.com/sales/pricing",
      price_per_seat: 25,
    },
  ],
  total: 5,
  cached: false,
};

@Component({
  selector: "dz-example",
  imports: [ToolCallCard],
  template: `
    <ng-template #globe>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.2" />
        <path
          d="M2 8h12M8 2c2.2 2 2.2 10 0 12M8 2c-2.2 2-2.2 10 0 12"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
        />
      </svg>
    </ng-template>
    <div style="display: grid; gap: 10px; width: 100%; max-width: 480px">
      <dz-tool-call-card
        name="search_web"
        status="success"
        summary="Searched the web for 'CRM pricing 2026'"
        [icon]="globe"
        [args]="args"
        [result]="result"
        [duration]="1420"
        [open]="open()"
        (onOpenChange)="open.set($event)"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly args = ARGS;
  protected readonly result = RESULT;
  protected readonly open = signal(true);
}
