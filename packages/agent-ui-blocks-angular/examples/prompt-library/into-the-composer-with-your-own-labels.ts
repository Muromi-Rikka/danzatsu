import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { PromptLibrary } from "@danzatsu/agent-ui-blocks-angular/prompt-library";
import type { PromptTemplate } from "@danzatsu/agent-ui-blocks-angular/prompt-library";

const SAVED: PromptTemplate[] = [
  {
    id: "email",
    title: "Draft a cold email",
    category: "Sales",
    body: "Draft a short cold email to {name}, {role} at {company}. Open with {hook} and ask for a 15-minute call.",
    variables: {
      name: { description: "First name of the person" },
      role: { description: "Their job title" },
      company: { description: "Where they work" },
      hook: { description: "Something specific about them" },
    },
  },
  {
    id: "meeting",
    title: "Summarize a meeting",
    category: "Notes",
    body: "Summarize the meeting below for {audience} in under {length}. Lead with the decisions.",
    variables: {
      audience: { description: "Who reads the summary" },
      length: { description: "How long it may be", default: "150 words" },
    },
  },
  {
    id: "polish",
    title: "Polish a paragraph",
    category: "Writing",
    body: "Polish this paragraph for {tone} readers and keep it under {length}: {paragraph}",
    variables: {
      tone: { description: "How it should sound", default: "friendly" },
      length: { description: "Maximum length", default: "120 words" },
      paragraph: { description: "The paragraph to polish" },
    },
  },
];

@Component({
  selector: "dz-example",
  imports: [PromptLibrary],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 640px">
      <dz-prompt-library
        [templates]="templates"
        title="Saved prompts"
        useLabel="Insert"
        (onCopy)="copied.set(true)"
        (onUse)="use($event.prompt)"
      />
      <p>
        @if (draft()) {
          Inserted into the composer: “{{ draft() }}”
        } @else {
          Pick a saved prompt to insert it.
        }
        @if (copied()) {
          Copied to the clipboard.
        }
      </p>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly templates = SAVED;
  protected readonly draft = signal<string | null>(null);
  protected readonly copied = signal(false);

  protected use(prompt: string): void {
    this.draft.set(prompt);
    this.copied.set(false);
  }
}
