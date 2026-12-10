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

const ANSWER = `**Alfama** is the best fit for the 12-person offsite: walkable, quiet in the mornings and inside the budget you set [1][3].

- **Dates:** 14–16 May works for everyone, Jonas joins on day two [2].
- **Stay:** two linked houses in Alfama come to €2,880 for three nights, about 20% less than the hotel [1][4].
- **Flights:** direct flights from Berlin and Munich land before 10:30, so day one can start after lunch.

Book the houses this week – only one May weekend is still free.`;

@Component({
  selector: "dz-example-tile",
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

@Component({
  selector: "dz-example",
  imports: [AiAnswer, Tile],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 640px">
      @if (show()) {
        <dz-ai-answer
          question="Where should we hold the team offsite in Lisbon?"
          [sources]="sources()"
          [answer]="answer"
          [streaming]="streaming()"
          (onStop)="streaming.set(false)"
        />
      }
      @if (!streaming()) {
        <button type="button" style="width: fit-content" (click)="again()">Stream it again</button>
      }
      <ng-template #notion><dz-example-tile bg="#fff" letter="N" /></ng-template>
      <ng-template #slack><dz-example-tile bg="#4a154b" letter="S" /></ng-template>
      <ng-template #wiki><dz-example-tile bg="#111" letter="W" /></ng-template>
      <ng-template #airbnb><dz-example-tile bg="#fff" letter="A" /></ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly notion = viewChild.required<TemplateRef<unknown>>("notion");
  private readonly slack = viewChild.required<TemplateRef<unknown>>("slack");
  private readonly wiki = viewChild.required<TemplateRef<unknown>>("wiki");
  private readonly airbnb = viewChild.required<TemplateRef<unknown>>("airbnb");

  protected readonly answer = ANSWER;
  protected readonly streaming = signal(true);
  protected readonly show = signal(true);
  protected readonly round = signal(0);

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
      name: "Airbnb",
      title: "Two linked houses in Alfama, sleeps 14",
      href: "https://www.airbnb.com",
      icon: this.airbnb(),
      snippet: "€2,880 for 3 nights · 7 bedrooms · rooftop terrace.",
    },
  ]);

  protected again(): void {
    this.round.update((value) => value + 1);
    this.streaming.set(true);
    this.show.set(false);
    setTimeout(() => this.show.set(true));
  }
}
