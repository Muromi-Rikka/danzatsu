import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { CitedAnswer } from "@danzatsu/agent-ui-blocks-angular/cited-answer";
import type {
  CitedAction,
  CitedSegment,
  CitedSource,
} from "@danzatsu/agent-ui-blocks-angular/cited-answer";

const SOURCES: CitedSource[] = [
  {
    id: "caching",
    site: "Tokenwise",
    title: "Prompt caching, explained: what gets stored and for how long",
    url: "https://tokenwise.dev/blog/prompt-caching",
    date: "Sep 18, 2026",
    quote:
      "A cached prefix is read instead of recomputed. On prompts over 10,000 tokens this cut time to first token by up to 80% in our tests.",
    highlight: ["read instead of recomputed", "cut time to first token by up to 80%"],
  },
  {
    id: "prompts",
    site: "Latency Notes",
    title: "Designing cache-friendly prompts",
    url: "https://latencynotes.io/cache-friendly-prompts",
    date: "Aug 2, 2026",
    quote:
      "Keep the stable part – system prompt, tool definitions, long documents – at the very start, and put anything that changes per request after it.",
    highlight: ["at the very start", "anything that changes per request after it"],
  },
  {
    id: "semantic",
    site: "Inference Weekly",
    title: "Semantic caching for LLM apps in production",
    url: "https://inferenceweekly.com/semantic-caching",
    date: "Jul 24, 2026",
    quote:
      "For FAQ-style traffic, the semantic cache answered 31% of requests without calling the model at all, at a median of 40 ms.",
    highlight: ["31% of requests", "median of 40 ms"],
  },
];

const SEGMENTS: CitedSegment[] = [
  {
    text: "The biggest win is prompt caching: the provider reuses the processed start of your prompt, so a long system prompt isn't recomputed on every call.",
    cite: ["caching"],
  },
  {
    text: " On prompts over 10K tokens that can cut time to first token by up to 80%.",
    cite: ["caching"],
  },
  {
    text: " It only works while that start stays identical, so put the system prompt, tools and long documents first and anything that changes per request last.",
    cite: ["prompts", "caching"],
  },
  {
    text: "For repeated questions, add a semantic cache in front of the model: close matches get a stored answer in about 40 ms,",
    cite: ["semantic"],
    paragraph: true,
  },
  {
    text: " which covered nearly a third of FAQ-style traffic in one production setup.",
    cite: ["semantic"],
  },
];

@Component({
  selector: "dz-example",
  imports: [CitedAnswer],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 680px">
      <dz-cited-answer
        [segments]="segments"
        [sources]="sources"
        [pagesRead]="12"
        [action]="action()"
        (onOpenSource)="opened.set($event.site)"
      />
      <p>
        @if (opened()) {
          Source opened: {{ opened() }}.
        } @else {
          Citations are mapped from your model's blocks.
        }
        @if (followUps() > 0) {
          Follow-up queued {{ followUps() }}×.
        }
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly segments = SEGMENTS;
  protected readonly sources = SOURCES;
  protected readonly opened = signal<string | null>(null);
  protected readonly followUps = signal(0);
  protected readonly action = signal<CitedAction>({
    label: "Follow up",
    onClick: () => this.followUps.update((value) => value + 1),
  });
}
