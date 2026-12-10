import {
  ChangeDetectionStrategy,
  Component,
  computed,
  signal,
  TemplateRef,
  viewChild,
} from "@angular/core";
import { ChatComposer } from "@danzatsu/agent-ui-blocks-angular/chat-composer";
import type { ComposerApp } from "@danzatsu/agent-ui-blocks-angular/chat-composer";

@Component({
  selector: "dz-example-gmail",
  styles: [":host { display: contents; }"],
  template: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" fill="#f1f3f4" />
    <path d="M4 18V8l8 6 8-6v10" fill="none" stroke="#c5221f" stroke-width="2.2" />
  </svg>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class GmailMark {}

@Component({
  selector: "dz-example-notion",
  styles: [":host { display: contents; }"],
  template: `<svg viewBox="0 0 24 24" aria-hidden="true">
    <rect width="24" height="24" fill="#111" />
    <path d="M7 17V7l4 2 6-2v10" fill="none" stroke="#fff" stroke-width="2" />
  </svg>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class NotionMark {}

@Component({
  selector: "dz-example",
  imports: [ChatComposer, GmailMark, NotionMark],
  template: `
    <div style="display: grid; gap: 10px; width: 100%; max-width: 640px">
      <dz-chat-composer
        [folders]="folders"
        [folder]="folder()"
        (onFolderChange)="folder.set($event)"
        [apps]="apps()"
        [connectedApps]="connected()"
        (onAppsChange)="connected.set($event)"
      />
      <p>Folder: {{ folder() ?? "none" }} · Apps: {{ appsLabel() }}</p>
      <ng-template #gmail><dz-example-gmail /></ng-template>
      <ng-template #notion><dz-example-notion /></ng-template>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export default class Example {
  private readonly gmail = viewChild.required<TemplateRef<unknown>>("gmail");
  private readonly notion = viewChild.required<TemplateRef<unknown>>("notion");

  protected readonly folders = ["Website relaunch", "Hiring", "Research"];
  protected readonly folder = signal<string | null>("Research");
  protected readonly connected = signal<string[]>(["gmail"]);
  protected readonly apps = computed<ComposerApp[]>(() => [
    { id: "gmail", name: "Gmail", Logo: this.gmail() },
    { id: "notion", name: "Notion", Logo: this.notion() },
  ]);
  protected appsLabel(): string {
    return this.connected().length ? this.connected().join(", ") : "none";
  }
}
