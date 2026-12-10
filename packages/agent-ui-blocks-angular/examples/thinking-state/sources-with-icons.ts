import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
import { ThinkingState } from "@danzatsu/agent-ui-blocks-angular/thinking-state";
import type { ThinkingEntry } from "@danzatsu/agent-ui-blocks-angular/thinking-state";

@Component({
  selector: "dz-example",
  imports: [ThinkingState],
  template: `
    <div style="display: grid; width: 100%; max-width: 480px">
      <dz-thinking-state [steps]="steps()" [stepMs]="3200" [loop]="true" />
      <ng-template #slackTile>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" fill="#4a154b" />
          <text
            x="12"
            y="16.5"
            text-anchor="middle"
            font-family="Inter, sans-serif"
            font-size="11"
            font-weight="700"
            fill="rgba(255,255,255,0.95)"
          >
            S
          </text>
        </svg>
      </ng-template>
      <ng-template #notionTile>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" fill="#202020" />
          <text
            x="12"
            y="16.5"
            text-anchor="middle"
            font-family="Inter, sans-serif"
            font-size="11"
            font-weight="700"
            fill="rgba(255,255,255,0.95)"
          >
            N
          </text>
        </svg>
      </ng-template>
      <ng-template #wikiTile>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" fill="#111" />
          <text
            x="12"
            y="16.5"
            text-anchor="middle"
            font-family="Inter, sans-serif"
            font-size="11"
            font-weight="700"
            fill="rgba(255,255,255,0.95)"
          >
            W
          </text>
        </svg>
      </ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly slackTile = viewChild<TemplateRef<unknown>>("slackTile");
  private readonly notionTile = viewChild<TemplateRef<unknown>>("notionTile");
  private readonly wikiTile = viewChild<TemplateRef<unknown>>("wikiTile");

  protected readonly steps = computed<ThinkingEntry[]>(() => [
    {
      kind: "search",
      label: "Searched",
      activeLabel: "Searching the web",
      sources: [
        {
          label: "Slack – #launch",
          icon: this.slackTile(),
          href: "https://slack.com",
        },
        {
          label: "Notion – Roadmap",
          icon: this.notionTile(),
          href: "https://notion.so",
          tooltip: "Team roadmap",
        },
      ],
      moreSources: [
        {
          label: "Wikipedia – Product launch",
          icon: this.wikiTile(),
          href: "https://en.wikipedia.org",
        },
      ],
    },
    { label: "Comparing the results" },
    { label: "Drafting the summary" },
  ]);
}
