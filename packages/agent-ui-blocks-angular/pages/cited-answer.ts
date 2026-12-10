import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  signal,
  viewChild,
} from "@angular/core";
import { CitedAnswer } from "@danzatsu/agent-ui-blocks-angular/cited-answer";
import type {
  CitedAction,
  CitedSegment,
  CitedSource,
} from "@danzatsu/agent-ui-blocks-angular/cited-answer";
import "../../../packages/site/src/pages/cited-answer.css";

const SOURCES: CitedSource[] = [
  {
    id: "caching",
    site: "Tokenwise",
    title: "Prompt caching, explained: what gets stored and for how long",
    url: "https://tokenwise.dev/blog/prompt-caching",
    date: "Sep 18, 2026",
    quote:
      "A cached prefix is read instead of recomputed. On prompts over 10,000 tokens this cut time to first token by up to 80% in our tests, and cached input is billed at a fraction of the normal rate.",
    highlight: ["read instead of recomputed", "cut time to first token by up to 80%"],
  },
  {
    id: "prompts",
    site: "Latency Notes",
    title: "Designing cache-friendly prompts",
    url: "https://latencynotes.io/cache-friendly-prompts",
    date: "Aug 2, 2026",
    quote:
      "Keep the stable part – system prompt, tool definitions, long documents – at the very start, and put anything that changes per request after it. A single changed character early on invalidates everything behind it.",
    highlight: [
      "at the very start",
      "anything that changes per request after it",
      "invalidates everything behind it",
    ],
  },
  {
    id: "semantic",
    site: "Inference Weekly",
    title: "Semantic caching for LLM apps in production",
    url: "https://inferenceweekly.com/semantic-caching",
    date: "Jul 24, 2026",
    quote:
      "For FAQ-style traffic, the semantic cache answered 31% of requests without calling the model at all, at a median of 40 ms. We only serve a stored answer above a similarity of 0.92.",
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
  {
    text: " Stream the rest, so people see the first words while the answer is still being written.",
  },
];

@Component({
  selector: "dz-page",
  imports: [CitedAnswer],
  template: `
    <div
      #root
      [attr.class]="bare ? null : 'ca-demo'"
      (pointerenter)="stop()"
      (pointerdown)="stop()"
      (keydown)="stop()"
      (focusin)="stop()"
    >
      <dz-cited-answer
        [segments]="segments"
        [sources]="sources"
        [pagesRead]="12"
        [action]="action"
        (onOpenSource)="noop()"
      />
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly segments = SEGMENTS;
  protected readonly sources = SOURCES;
  protected readonly action: CitedAction = { label: "Follow up", onClick: () => {} };
  private stopped = false;
  private timer = 0;

  constructor() {
    afterNextRender(() => {
      if (this.bare) return;
      this.next(0);
    });
  }

  protected stop(): void {
    this.stopped = true;
  }
  protected noop(): void {}

  private next(step: number): void {
    const story: Array<[number, () => void]> = [
      [700, () => this.hover(this.marker("caching"), "pointerover")],
      [2600, () => this.hover(this.marker("caching"), "pointerout")],
      [500, () => this.chipClick("prompts")],
      [3800, () => this.query(".ui-cac__close")?.click()],
      [1800, () => {}],
    ];
    if (this.stopped) return;
    this.timer = window.setTimeout(() => {
      if (this.stopped) return;
      story[step]![1]();
      this.next((step + 1) % story.length);
    }, story[step]![0]);
  }

  private query(selector: string): HTMLElement | null {
    return this.rootRef()?.nativeElement.querySelector(selector) ?? null;
  }
  private marker(id: string): HTMLElement | null {
    return this.query(`.ui-cac__marker[data-source="${id}"]`);
  }
  private hover(element: HTMLElement | null, kind: "pointerover" | "pointerout"): void {
    if (!element) return;
    this.stopped = true;
    element.dispatchEvent(
      new PointerEvent(kind, {
        bubbles: true,
        pointerType: "mouse",
        relatedTarget: kind === "pointerout" ? (this.rootRef()?.nativeElement ?? null) : null,
      }),
    );
    this.stopped = false;
  }
  private chipClick(id: string): void {
    this.stopped = true;
    this.query(`.ui-cac__chip[data-source="${id}"]`)?.click();
    this.stopped = false;
  }
}
