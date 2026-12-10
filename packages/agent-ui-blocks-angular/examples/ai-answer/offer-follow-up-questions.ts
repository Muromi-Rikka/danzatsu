import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  TemplateRef,
  viewChild,
  input,
} from "@angular/core";
import { AiAnswer } from "@danzatsu/agent-ui-blocks-angular/ai-answer";
import type { AnswerSource } from "@danzatsu/agent-ui-blocks-angular/ai-answer";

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

const ANSWERS: Record<string, string> = {
  "Where should we hold the team offsite in Lisbon?": `**Alfama** is the best fit: walkable, quiet in the mornings and inside the budget you set [1].

- **Dates:** 14–16 May works for everyone, Jonas joins on day two [2].
- **Stay:** two linked houses in Alfama come to €2,880 for three nights [3].`,
  "What does the budget cover?": `The €4,500 budget covers three nights for 12 people: **€2,880** for the houses and about **€1,200** for flights, leaving a little for dinners [1][3].

- Breakfast is not included, so plan a caterer for the mornings.`,
  "Who can make which dates?": `Everyone can make **14–16 May**; Jonas joins on the 15th [2].

- Sofia and Theo need to leave by Saturday evening.`,
};

@Component({
  selector: "dz-example",
  imports: [AiAnswer, Tile],
  template: `
    <div style="display: grid; width: 100%; max-width: 640px">
      <dz-ai-answer
        [question]="question()"
        [sources]="sources()"
        [answer]="answer()"
        [followUps]="followUps()"
        (onFollowUp)="question.set($event)"
      />
      <ng-template #notion><dz-example-tile bg="#fff" letter="N" /></ng-template>
      <ng-template #slack><dz-example-tile bg="#4a154b" letter="S" /></ng-template>
      <ng-template #airbnb><dz-example-tile bg="#fff" letter="A" /></ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly notion = viewChild.required<TemplateRef<unknown>>("notion");
  private readonly slack = viewChild.required<TemplateRef<unknown>>("slack");
  private readonly airbnb = viewChild.required<TemplateRef<unknown>>("airbnb");

  protected readonly question = signal("Where should we hold the team offsite in Lisbon?");
  protected readonly answer = computed(() => ANSWERS[this.question()] ?? "");
  protected readonly followUps = computed(() =>
    Object.keys(ANSWERS).filter((entry) => entry !== this.question()),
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
      name: "Airbnb",
      title: "Two linked houses in Alfama, sleeps 14",
      href: "https://www.airbnb.com",
      icon: this.airbnb(),
      snippet: "€2,880 for 3 nights · 7 bedrooms · rooftop terrace.",
    },
  ]);
}
