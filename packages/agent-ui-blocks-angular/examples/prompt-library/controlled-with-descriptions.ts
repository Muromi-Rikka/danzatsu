import { ChangeDetectionStrategy, Component, signal } from "@angular/core";
import { PromptLibrary } from "@danzatsu/agent-ui-blocks-angular/prompt-library";
import type { PromptTemplate } from "@danzatsu/agent-ui-blocks-angular/prompt-library";

const TEMPLATES: PromptTemplate[] = [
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
    id: "error",
    title: "Explain an error",
    category: "Debug",
    body: "Explain this {language} error in plain words: {error}. Say what most likely caused it and suggest a fix.",
    variables: {
      language: { description: "Programming language" },
      error: { description: "The error message" },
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
        [value]="selected()"
        (onSelect)="selected.set($event)"
        (onUse)="draft.set($event.prompt)"
      />
      @if (draft()) {
        <p>Composer would receive: “{{ draft() }}”</p>
      } @else {
        <p>Fill the variables to use the prompt.</p>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  protected readonly templates = TEMPLATES;
  protected readonly selected = signal("release");
  protected readonly draft = signal<string | null>(null);
}
