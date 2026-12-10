import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  signal,
  viewChild,
  untracked,
} from "@angular/core";
import { PromptLibrary } from "@danzatsu/agent-ui-blocks-angular/prompt-library";
import type { PromptTemplate } from "@danzatsu/agent-ui-blocks-angular/prompt-library";
import "../../../packages/site/src/pages/prompt-library.css";

const TEMPLATES: PromptTemplate[] = [
  {
    id: "meeting",
    title: "Summarize a meeting",
    category: "Notes",
    body: "Summarize the meeting below for {audience} in under {length}. Lead with the decisions, then list open questions about {topic}.",
    variables: {
      audience: { description: "Who reads the summary" },
      length: { description: "How long it may be", default: "150 words" },
      topic: { description: "What the open questions are about" },
    },
  },
  {
    id: "release",
    title: "Write release notes",
    category: "Product",
    body: "Write release notes for {product} {version} for {audience}. Keep the tone {tone} and group the changes into New, Improved and Fixed.",
    variables: {
      product: { description: "Name of the product" },
      version: { description: "Version number, e.g. 2.4" },
      audience: { description: "Who reads the notes" },
      tone: { description: "How it should sound", default: "friendly" },
    },
  },
  {
    id: "error",
    title: "Explain an error",
    category: "Debug",
    body: "Explain this {language} error in plain words: {error}. Say what most likely caused it and suggest a fix that works with {framework}.",
    variables: {
      language: { description: "Programming language" },
      error: { description: "The error message" },
      framework: { description: "Framework or runtime in use" },
    },
  },
  {
    id: "email",
    title: "Draft a cold email",
    category: "Sales",
    body: "Draft a short cold email to {name}, {role} at {company}. Open with {hook} and ask for a 15-minute call. No more than {length}.",
    variables: {
      name: { description: "First name of the person" },
      role: { description: "Their job title" },
      company: { description: "Where they work" },
      hook: { description: "Something specific about them" },
      length: { description: "How long it may be", default: "120 words" },
    },
  },
];

const TAKES: Array<{ id: string; type: Array<[string, string]> }> = [
  {
    id: "release",
    type: [
      ["product", "Relay"],
      ["version", "2.4"],
      ["audience", "existing customers"],
    ],
  },
  {
    id: "error",
    type: [
      ["language", "TypeScript"],
      ["error", "Cannot read properties of undefined"],
      ["framework", "Next.js"],
    ],
  },
  {
    id: "meeting",
    type: [
      ["audience", "the design team"],
      ["topic", "the onboarding flow"],
    ],
  },
];

function typeValue(element: HTMLInputElement, text: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.bind(
    element,
  );
  setter?.(text);
  element.dispatchEvent(new Event("input", { bubbles: true }));
}

@Component({
  selector: "dz-page",
  imports: [PromptLibrary],
  template: `
    <div
      #root
      [attr.class]="bare ? null : 'pli-demo'"
      (pointerenter)="stop()"
      (pointerdown)="stop()"
      (keydown)="stop()"
      (focusin)="stop()"
    >
      @for (round of roundViews(); track round) {
        <dz-prompt-library
          [templates]="templates"
          [value]="selected()"
          (onSelect)="selected.set($event)"
          (onUse)="noop()"
        />
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Page {
  private readonly rootRef = viewChild<ElementRef<HTMLElement>>("root");
  protected readonly bare = new URLSearchParams(location.search).get("bare") === "1";
  protected readonly templates = TEMPLATES;
  protected readonly selected = signal("meeting");
  protected readonly round = signal(0);
  protected readonly roundViews = computed(() => [this.round()]);
  private stopped = false;
  private timer = 0;
  private readonly started = signal(false);

  constructor() {
    afterNextRender(() => {
      this.started.set(true);
    });
    effect((onCleanup) => {
      const round = this.round();
      if (this.bare || !this.started() || this.stopped) return;
      untracked(() => this.run(round));
      onCleanup(() => window.clearTimeout(this.timer));
    });
  }

  protected stop(): void {
    this.stopped = true;
  }
  protected noop(): void {}

  private run(round: number): void {
    const take = TAKES[round % TAKES.length]!;
    const story: Array<[number, () => void]> = [
      [round === 0 ? 700 : 900, () => this.selected.set(take.id)],
    ];
    take.type.forEach(([name, text], at) => {
      for (let end = 1; end <= text.length; end += 1) {
        const delay = end === 1 ? (at === 0 && round === 0 ? 2500 : 520) : 55 + ((end * 37) % 40);
        story.push([
          delay,
          () => {
            const input = this.rootRef()?.nativeElement.querySelector<HTMLInputElement>(
              `.ui-plic__panel:not([data-out]) .ui-plic__input[data-var="${name}"]`,
            );
            if (input) typeValue(input, text.slice(0, end));
          },
        ]);
      }
    });
    story.push([3600, () => this.round.update((value) => value + 1)]);
    this.walk(story, 0);
  }

  private walk(story: Array<[number, () => void]>, step: number): void {
    if (this.stopped || step >= story.length) return;
    this.timer = window.setTimeout(() => {
      if (this.stopped) return;
      story[step]![1]();
      this.walk(story, step + 1);
    }, story[step]![0]);
  }
}
