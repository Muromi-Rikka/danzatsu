import {
  ChangeDetectionStrategy,
  Component,
  TemplateRef,
  computed,
  viewChild,
} from "@angular/core";
import { ThinkingState } from "@danzatsu/agent-ui-blocks-angular/thinking-state";
import type { ThinkingEntry } from "@danzatsu/agent-ui-blocks-angular/thinking-state";
import "../../../packages/site/src/pages/thinking-state.css";

@Component({
  selector: "dz-page",
  imports: [ThinkingState],
  template: `
    <div class="thinkc-demo">
      @if (bare) {
        <dz-thinking-state [steps]="steps()" [stepMs]="60000" />
      } @else {
        <dz-thinking-state [steps]="steps()" [loop]="true" />
      }
      <ng-template #slackTile>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" fill="#fff" />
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
      <ng-template #xTile>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" fill="#000" />
          <text
            x="12"
            y="16.5"
            text-anchor="middle"
            font-family="Inter, sans-serif"
            font-size="11"
            font-weight="700"
            fill="rgba(255,255,255,0.95)"
          >
            X
          </text>
        </svg>
      </ng-template>
      <ng-template #notionTile>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" fill="#fff" />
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
          <rect width="24" height="24" fill="#fff" />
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
      <ng-template #flightsTile>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" fill="#fff" />
          <text
            x="12"
            y="16.5"
            text-anchor="middle"
            font-family="Inter, sans-serif"
            font-size="11"
            font-weight="700"
            fill="rgba(255,255,255,0.95)"
          >
            G
          </text>
        </svg>
      </ng-template>
      <ng-template #bookingTile>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" fill="#fff" />
          <text
            x="12"
            y="16.5"
            text-anchor="middle"
            font-family="Inter, sans-serif"
            font-size="11"
            font-weight="700"
            fill="rgba(255,255,255,0.95)"
          >
            B
          </text>
        </svg>
      </ng-template>
      <ng-template #airbnbTile>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <rect width="24" height="24" fill="#fff" />
          <text
            x="12"
            y="16.5"
            text-anchor="middle"
            font-family="Inter, sans-serif"
            font-size="11"
            font-weight="700"
            fill="rgba(255,255,255,0.95)"
          >
            A
          </text>
        </svg>
      </ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";

  private readonly slackTile = viewChild<TemplateRef<unknown>>("slackTile");
  private readonly xTile = viewChild<TemplateRef<unknown>>("xTile");
  private readonly notionTile = viewChild<TemplateRef<unknown>>("notionTile");
  private readonly wikiTile = viewChild<TemplateRef<unknown>>("wikiTile");
  private readonly flightsTile = viewChild<TemplateRef<unknown>>("flightsTile");
  private readonly bookingTile = viewChild<TemplateRef<unknown>>("bookingTile");
  private readonly airbnbTile = viewChild<TemplateRef<unknown>>("airbnbTile");

  protected readonly steps = computed<ThinkingEntry[]>(() => [
    {
      kind: "search",
      label: "Searched",
      activeLabel: "Searching",
      sources: [
        { label: "Slack – #team-offsite", icon: this.slackTile(), href: "https://slack.com" },
        { label: "X – @lisbonguide", icon: this.xTile(), href: "https://x.com" },
        {
          label: "Notion – Offsite plan",
          icon: this.notionTile(),
          href: "https://www.notion.so",
        },
        {
          label: "Wikipedia – Lisbon",
          icon: this.wikiTile(),
          href: "https://en.wikipedia.org/wiki/Lisbon",
        },
      ],
      moreSources: [
        {
          label: "Google Flights – LIS",
          icon: this.flightsTile(),
          href: "https://www.google.com/travel/flights",
        },
        {
          label: "Booking.com – Lisbon",
          icon: this.bookingTile(),
          href: "https://www.booking.com",
        },
        {
          label: "Airbnb – Alfama",
          icon: this.airbnbTile(),
          href: "https://www.airbnb.com",
        },
      ],
    },
    { label: "Reading 7 sources about the trip" },
    { label: "Comparing flights and hotels" },
    { label: "Checking dates against the team calendar" },
    { label: "Drafting the offsite agenda" },
  ]);
}
