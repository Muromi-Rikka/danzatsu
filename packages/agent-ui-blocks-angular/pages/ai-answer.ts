import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { AiAnswer } from "@danzatsu/agent-ui-blocks-angular/ai-answer";
import type { AnswerSource } from "@danzatsu/agent-ui-blocks-angular/ai-answer";
import "../../../packages/site/src/pages/ai-answer.css";

@Component({
  selector: "dz-page-tile",
  styles: [":host { display: contents; }"],
  template: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" [attr.fill]="bg()" />
    <text
      x="12"
      y="16.5"
      text-anchor="middle"
      font-family="Inter, sans-serif"
      font-size="11"
      font-weight="700"
      [attr.fill]="bg() === '#fff' ? '#111' : 'rgba(255,255,255,0.95)'"
    >
      {{ letter() }}
    </text>
  </svg>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class Tile {
  readonly bg = input<string>();
  readonly letter = input<string>();
}

const ANSWERS: Record<string, string> = {
  "Where should we hold the team offsite in Lisbon?": `**Alfama** is the best fit for the 12-person offsite: walkable, quiet in the mornings and inside the budget you set [1][3].

- **Dates:** 14–16 May works for everyone, Jonas joins on day two [2].
- **Stay:** two linked houses in Alfama come to €2,880 for three nights, about 20% less than the hotel [5][6].
- **Flights:** direct flights from Berlin and Munich land before 10:30, so day one can start after lunch [4].

Book the houses this week – only one May weekend is still free [5].`,
  "Compare the houses with the hotel": `The **houses** win on price and space, the **hotel** on convenience [5][6].

- **Price:** €2,880 for the houses against €3,640 for the hotel, both for three nights [5][6].
- **Working space:** the houses have a rooftop terrace and two living rooms; the hotel adds a bookable meeting room [5][6].
- **Breakfast:** included at the hotel, at the houses you'd plan a caterer for the mornings [6].

For a team that wants to work together, the houses are the better choice [1].`,
  "Draft a three-day agenda": `A light agenda that works around Jonas arriving on day two [2]:

- **Thursday:** land before 10:30, lunch in Alfama, afternoon walk and a team dinner [4][3].
- **Friday:** strategy morning on the rooftop, Jonas joins at noon, workshops in the afternoon [2][5].
- **Saturday:** planning wrap-up, then a free afternoon before the evening flights [1].

I kept the mornings for focused work and the afternoons for time together.`,
};

const QUESTIONS = Object.keys(ANSWERS);

@Component({
  selector: "dz-page",
  imports: [AiAnswer, Tile],
  template: `
    <div class="answer-demo">
      <dz-ai-answer
        [question]="question()"
        [sources]="sources()"
        [answer]="answer()"
        [followUps]="bare ? [] : followUps()"
        [framed]="true"
        [speed]="bare ? 0.0001 : 38"
        (onFollowUp)="question.set($event)"
      />
      <ng-template #notion><dz-page-tile bg="#fff" letter="N" /></ng-template>
      <ng-template #slack><dz-page-tile bg="#fff" letter="S" /></ng-template>
      <ng-template #wiki><dz-page-tile bg="#fff" letter="W" /></ng-template>
      <ng-template #flights><dz-page-tile bg="#fff" letter="G" /></ng-template>
      <ng-template #airbnb><dz-page-tile bg="#fff" letter="A" /></ng-template>
      <ng-template #booking><dz-page-tile bg="#fff" letter="B" /></ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly notion = viewChild.required<TemplateRef<unknown>>("notion");
  private readonly slack = viewChild.required<TemplateRef<unknown>>("slack");
  private readonly wiki = viewChild.required<TemplateRef<unknown>>("wiki");
  private readonly flights = viewChild.required<TemplateRef<unknown>>("flights");
  private readonly airbnb = viewChild.required<TemplateRef<unknown>>("airbnb");
  private readonly booking = viewChild.required<TemplateRef<unknown>>("booking");

  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly question = signal(QUESTIONS[0]!);
  protected readonly answer = computed(() => ANSWERS[this.question()]!);
  protected readonly followUps = computed(() =>
    QUESTIONS.filter((entry) => entry !== this.question()),
  );
  protected readonly sources = computed<AnswerSource[]>(() => [
    {
      name: "Notion",
      title: "Offsite plan – shortlist and budget",
      href: "https://www.notion.so",
      icon: this.notion(),
      snippet: "Shortlist: Alfama, Baixa, LX Factory. Budget €4,500 for three nights, 12 people.",
    },
    {
      name: "Slack",
      title: "#team-offsite – who can make which dates",
      href: "https://slack.com",
      icon: this.slack(),
      snippet: "14–16 May works for everyone. Jonas can only fly in on the 15th.",
    },
    {
      name: "Wikipedia",
      title: "Alfama – the oldest district of Lisbon",
      href: "https://en.wikipedia.org/wiki/Alfama",
      icon: this.wiki(),
      snippet: "Alfama is the oldest district of Lisbon, between the castle and the Tejo.",
    },
    {
      name: "Google Flights",
      title: "BER and MUC → LIS, Thursday 14 May",
      href: "https://www.google.com/travel/flights",
      icon: this.flights(),
      snippet: "Direct flights from Berlin and Munich. Round trip from €184.",
    },
    {
      name: "Airbnb",
      title: "Two linked houses in Alfama, sleeps 14",
      href: "https://www.airbnb.com",
      icon: this.airbnb(),
      snippet: "€2,880 for 3 nights · 7 bedrooms · rooftop terrace.",
    },
    {
      name: "Booking.com",
      title: "Hotels in Baixa for 12 guests",
      href: "https://www.booking.com",
      icon: this.booking(),
      snippet: "Hotel Baixa Lisboa, 12 rooms, €3,640 incl. breakfast.",
    },
  ]);
}
