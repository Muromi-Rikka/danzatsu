import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import type { OnDestroy } from "@angular/core";
import { ToolCallCard, ToolCallGroup } from "@danzatsu/agent-ui-blocks-angular/tool-call-card";
import type { ToolCallStatus } from "@danzatsu/agent-ui-blocks-angular/tool-call-card";

// The demo: one chat turn where the agent searches, hits a timeout, retries,
// then reads the deal list – then the group folds and the story starts over.

interface Call {
  status: ToolCallStatus;
  summary: string;
  error?: string;
}

interface Story {
  search: Call;
  fetch?: Call;
  crm?: Call;
  open: boolean;
}

// From the live demo: search 1.5s, a failed fetch after 1.2s, a 1.6s pause before the
// retry, the retry 1.1s, the deal query 1.3s, 1.3s before the group folds, 3.7s before it starts over.
const TIMING = {
  search: 1500,
  fetch: 1200,
  hold: 1600,
  attempt: 1100,
  crm: 1300,
  fold: 1300,
  pause: 3700,
};

const SEARCH_ARGS = { query: "CRM pricing 2026 small sales team", max_results: 5 };
const SEARCH_RESULT = {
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
    {
      title: "Salesforce Starter Suite",
      url: "https://www.salesforce.com/sales/pricing",
      price_per_seat: 25,
    },
    { title: "Close CRM pricing", url: "https://www.close.com/pricing", price_per_seat: 49 },
  ],
  total: 5,
  cached: false,
};

const FETCH_ARGS = { url: "https://www.hubspot.com/pricing/sales", timeout_ms: 8000 };
const FETCH_RESULT = { status: 200, title: "Sales Hub Pricing", words: 2140 };
const FETCH_ERROR = "Request timed out after 8s – hubspot.com didn't respond.";

const CRM_ARGS = { stage: "negotiation", owner: "me", limit: 10 };
const CRM_RESULT = {
  count: 4,
  deals: [
    { name: "Northwind", value: 18_400 },
    { name: "Globex", value: 9_600 },
  ],
};

const SEARCH_RUNNING = "Searching the web for 'CRM pricing 2026'";
const SEARCH_DONE = "Searched the web for 'CRM pricing 2026'";
const FETCH_RUNNING = "Reading hubspot.com/pricing";
const FETCH_DONE = "Read hubspot.com/pricing";
const CRM_RUNNING = "Looking up open deals";
const CRM_DONE = "Found 4 open deals in negotiation";

// No startedAt: the group counts from its own first running stretch, and each card
// measures from the moment it appears – the way the demo reports its times.

function makeStory(): Story {
  return { search: { status: "running", summary: SEARCH_RUNNING }, open: true };
}

const stage =
  "display: grid; grid-template-columns: minmax(0, 460px); place-content: start center; width: 100%; padding-top: 56px;";
const chat = "display: grid; gap: 18px; min-width: 0;";
const you =
  "justify-self: end; max-width: 88%; margin: 0; padding: 10px 14px; border-radius: 18px 18px 6px; background: color-mix(in srgb, var(--gallery-ink) 6%, transparent); color: var(--gallery-ink); font-size: 14px; line-height: 1.45;";

@Component({
  selector: "dz-page",
  imports: [ToolCallCard, ToolCallGroup],
  template: `
    <div [attr.style]="stage" (pointerdown)="stop()" (keydown)="stop()" (focusin)="stop()">
      <div [attr.style]="chat">
        <p [attr.style]="you">Compare CRM pricing for our 10-person team and check open deals.</p>
        @for (r of [round()]; track r) {
          <dz-tool-call-group [open]="story().open" (onOpenChange)="setOpen($event)">
            <dz-tool-call-card
              name="search_web"
              [status]="story().search.status"
              [summary]="story().search.summary"
              [icon]="searchIcon"
              [args]="searchArgs"
              [result]="story().search.status === 'success' ? searchResult : undefined"
            />
            @if (story().fetch; as fetch) {
              <dz-tool-call-card
                name="fetch_page"
                [status]="fetch.status"
                [summary]="fetch.summary"
                [icon]="pageIcon"
                [args]="fetchArgs"
                [result]="fetch.status === 'success' ? fetchResult : undefined"
                [error]="fetch.error"
                (onRetry)="retryFromCard()"
              />
            }
            @if (story().crm; as crm) {
              <dz-tool-call-card
                name="crm.list_deals"
                [status]="crm.status"
                [summary]="crm.summary"
                [icon]="dealsIcon"
                [args]="crmArgs"
                [result]="crm.status === 'success' ? crmResult : undefined"
              />
            }
          </dz-tool-call-group>
        }
      </div>
    </div>
    <ng-template #searchIcon>
      <svg viewBox="0 0 16 16">
        <circle cx="7" cy="7" r="4.25" />
        <path d="m10.25 10.25 3 3" />
      </svg>
    </ng-template>
    <ng-template #pageIcon>
      <svg viewBox="0 0 16 16">
        <path d="M4 2.75h5l3 3v7.5H4z" />
        <path d="M9 2.75v3h3M6 9h4M6 11h3" />
      </svg>
    </ng-template>
    <ng-template #dealsIcon>
      <svg viewBox="0 0 16 16">
        <ellipse cx="8" cy="4" rx="4.75" ry="1.75" />
        <path
          d="M3.25 4v8c0 .97 2.13 1.75 4.75 1.75s4.75-.78 4.75-1.75V4M3.25 8c0 .97 2.13 1.75 4.75 1.75S12.75 8.97 12.75 8"
        />
      </svg>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page implements OnDestroy {
  protected readonly stage = stage;
  protected readonly chat = chat;
  protected readonly you = you;

  protected readonly round = signal(0);
  protected readonly story = signal<Story>(makeStory());
  protected readonly searchArgs = SEARCH_ARGS;
  protected readonly searchResult = SEARCH_RESULT;
  protected readonly fetchArgs = FETCH_ARGS;
  protected readonly fetchResult = FETCH_RESULT;
  protected readonly crmArgs = CRM_ARGS;
  protected readonly crmResult = CRM_RESULT;

  private stopped = false;
  private timers: number[] = [];
  private retry: () => void = () => {};

  constructor() {
    this.startRound();
  }

  protected stop(): void {
    this.stopped = true;
    this.clearTimers();
  }

  protected retryFromCard(): void {
    this.stop();
    this.retry();
  }

  protected setOpen(open: boolean): void {
    this.story.update((current) => ({ ...current, open }));
  }

  private clearTimers(): void {
    for (const timer of this.timers) window.clearTimeout(timer);
    this.timers = [];
  }

  private later(todo: () => void, ms: number): void {
    this.timers.push(window.setTimeout(todo, ms));
  }

  private startRound(): void {
    if (this.stopped) return;
    this.clearTimers();
    let elapsed = 0;
    const at = (ms: number, todo: () => void) => {
      elapsed += ms;
      this.later(todo, elapsed);
    };

    // Retry runs the fetch again, then lands the deal query and folds the group
    const attempt = () => {
      this.story.update((current) => ({
        ...current,
        fetch: { status: "running", summary: FETCH_RUNNING },
      }));
      this.later(
        () =>
          this.story.update((current) => ({
            ...current,
            fetch: { status: "success", summary: FETCH_DONE },
            crm: { status: "running", summary: CRM_RUNNING },
          })),
        TIMING.attempt,
      );
      this.later(
        () =>
          this.story.update((current) => ({
            ...current,
            crm: { status: "success", summary: CRM_DONE },
          })),
        TIMING.attempt + TIMING.crm,
      );
      this.later(() => this.setOpen(false), TIMING.attempt + TIMING.crm + TIMING.fold);
    };
    this.retry = attempt;

    at(TIMING.search, () =>
      this.story.update((current) => ({
        ...current,
        search: { ...current.search, status: "success", summary: SEARCH_DONE },
        fetch: { status: "running", summary: FETCH_RUNNING },
      })),
    );
    at(TIMING.fetch, () =>
      this.story.update((current) => ({
        ...current,
        fetch: { ...current.fetch!, status: "error", error: FETCH_ERROR },
      })),
    );
    at(TIMING.hold, attempt);
    at(TIMING.attempt + TIMING.crm + TIMING.fold + TIMING.pause, () => {
      this.story.set(makeStory());
      this.round.update((current) => current + 1);
      this.startRound();
    });
  }

  ngOnDestroy(): void {
    this.stop();
  }
}
